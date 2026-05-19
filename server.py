#!/usr/bin/env python3
import json, os, sys, uuid, urllib.parse
from http.server import HTTPServer, BaseHTTPRequestHandler
sys.path.insert(0, os.path.dirname(__file__))
import db

SESSIONS = {}
BASE_DIR = os.path.dirname(__file__)
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR = os.path.join(BASE_DIR, "static")
AVATARS_DIR = os.path.join(STATIC_DIR, "avatars")
os.makedirs(AVATARS_DIR, exist_ok=True)

ALLOWED_AVATAR_EXT = {'.jpg', '.jpeg', '.png', '.gif', '.webp'}
MAX_AVATAR_SIZE = 5 * 1024 * 1024  # 5MB

def parse_cookies(h):
    cookies = {}
    if h:
        for p in h.split(";"):
            p = p.strip()
            if "=" in p:
                k, v = p.split("=", 1)
                cookies[k.strip()] = v.strip()
    return cookies

def get_session_user(cookies):
    sid = cookies.get("session_id")
    if sid and sid in SESSIONS:
        return db.get_user_by_id(SESSIONS[sid])
    return None

def json_response(handler, data, status=200):
    body = json.dumps(data, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)

def html_response(handler, html, status=200):
    if isinstance(html, str): html = html.encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "text/html; charset=utf-8")
    handler.send_header("Content-Length", str(len(html)))
    handler.end_headers()
    handler.wfile.write(html)

def read_template(name):
    with open(os.path.join(TEMPLATES_DIR, name), "r", encoding="utf-8") as f:
        return f.read()

def parse_body(handler):
    length = int(handler.headers.get("Content-Length", 0))
    raw = handler.rfile.read(length).decode("utf-8")
    ct = handler.headers.get("Content-Type", "")
    if "application/json" in ct:
        return json.loads(raw) if raw else {}
    return dict(urllib.parse.parse_qsl(raw))

def is_valid_email(email):
    import re
    return bool(re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', email.strip()))

class KinoHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[{self.address_string()}] {fmt % args}")

    def _cookies(self):
        return parse_cookies(self.headers.get("Cookie", ""))

    def _user(self):
        return get_session_user(self._cookies())

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = dict(urllib.parse.parse_qsl(parsed.query))

        if path.startswith("/static/"):
            self._serve_static(path[8:])
            return

        # API
        user = self._user()

        if path == "/api/movies":
            movies = db.get_movies()
            for m in movies:
                r = db.get_avg_rating(m["id"])
                m["avg_rating"] = r["avg"]; m["rating_count"] = r["cnt"]
            json_response(self, movies); return

        if path == "/api/movie":
            mid = qs.get("id")
            if not mid: json_response(self, {"error": "no id"}, 400); return
            movie = db.get_movie(int(mid))
            if not movie: json_response(self, {"error": "not found"}, 404); return
            r = db.get_avg_rating(movie["id"])
            movie["avg_rating"] = r["avg"]; movie["rating_count"] = r["cnt"]
            movie["user_rating"] = db.get_user_rating(user["id"], movie["id"]) if user else None
            json_response(self, movie); return

        if path == "/api/reviews":
            mid = qs.get("movie_id")
            if not mid: json_response(self, {"error": "no movie_id"}, 400); return
            json_response(self, db.get_reviews_for_movie(int(mid))); return

        if path == "/api/recent_reviews":
            json_response(self, db.get_recent_reviews(10)); return

        if path == "/api/genres":
            json_response(self, db.get_genres()); return

        if path == "/api/me":
            if user:
                json_response(self, {
                    "id": user["id"], "username": user["username"],
                    "display_name": user.get("display_name") or user["username"],
                    "role": user["role"], "avatar": user.get("avatar")
                })
            else:
                json_response(self, {"error": "not logged in"}, 401)
            return

        if path == "/api/profile":
            uid = qs.get("id")
            if uid:
                target = db.get_user_by_id(int(uid))
            elif user:
                target = user
            else:
                json_response(self, {"error": "not logged in"}, 401); return
            if not target: json_response(self, {"error": "not found"}, 404); return
            is_own = user and user["id"] == target["id"]
            count = db.get_review_count_by_user(target["id"])
            data = {
                "id": target["id"],
                "username": target["username"],
                "display_name": target.get("display_name") or target["username"],
                "role": target["role"],
                "avatar": target.get("avatar"),
                "bio": target.get("bio"),
                "gender": target.get("gender"),
                "birthdate": target.get("birthdate"),
                "fav_genres": target.get("fav_genres"),
                "review_count": count,
                "is_own": is_own,
            }
            if not is_own:
                data.pop("email", None)
            else:
                data["email"] = target.get("email")
            json_response(self, data); return

        if path == "/api/my_reviews":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            uid = qs.get("user_id", user["id"])
            json_response(self, db.get_reviews_by_user(int(uid))); return

        if path == "/api/admin/movies":
            if not user or user["role"] != "admin":
                json_response(self, {"error": "forbidden"}, 403); return
            json_response(self, db.get_movies()); return

        routes = {
            "/": "index.html", "/index.html": "index.html",
            "/films.html": "films.html", "/movie.html": "movie.html",
            "/login.html": "login.html", "/register.html": "register.html",
            "/admin.html": "admin.html", "/profile.html": "profile.html",
            "/my_reviews.html": "my_reviews.html", "/user.html": "user.html",
        }
        tmpl = routes.get(path)
        if tmpl:
            html_response(self, read_template(tmpl))
        else:
            html_response(self, b"<h1>404</h1>", 404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        user = self._user()
        ct = self.headers.get("Content-Type", "")

        # Avatar upload (multipart)
        if path == "/api/upload_avatar":
            if not user:
                json_response(self, {"error": "Необходима авторизация"}, 401); return
            try:
                length = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(length)
                # Parse multipart manually
                boundary = None
                for part in ct.split(";"):
                    part = part.strip()
                    if part.startswith("boundary="):
                        boundary = part[9:].strip().encode()
                if not boundary:
                    json_response(self, {"error": "no boundary"}, 400); return

                # Split by boundary
                parts = raw.split(b"--" + boundary)
                file_data = None
                file_ext = ".jpg"
                for part in parts:
                    if b'filename=' in part:
                        header_end = part.find(b"\r\n\r\n")
                        if header_end == -1: continue
                        header = part[:header_end].decode("utf-8", errors="ignore")
                        body = part[header_end+4:]
                        if body.endswith(b"\r\n"): body = body[:-2]
                        # Get filename
                        for h in header.split("\r\n"):
                            if "filename=" in h:
                                fname = h.split("filename=")[-1].strip().strip('"')
                                _, ext = os.path.splitext(fname)
                                file_ext = ext.lower() if ext.lower() in ALLOWED_AVATAR_EXT else ".jpg"
                        file_data = body
                        break

                if not file_data:
                    json_response(self, {"error": "Файл не найден"}, 400); return
                if len(file_data) > MAX_AVATAR_SIZE:
                    json_response(self, {"error": "Файл слишком большой (макс 5MB)"}, 400); return

                # Delete old avatar
                old = user.get("avatar")
                if old:
                    old_path = os.path.join(AVATARS_DIR, old)
                    if os.path.isfile(old_path):
                        try: os.remove(old_path)
                        except: pass

                filename = f"user_{user['id']}_{uuid.uuid4().hex[:8]}{file_ext}"
                filepath = os.path.join(AVATARS_DIR, filename)
                with open(filepath, "wb") as f:
                    f.write(file_data)
                db.update_avatar(user["id"], filename)
                json_response(self, {"ok": True, "avatar": filename}); return
            except Exception as e:
                json_response(self, {"error": str(e)}, 500); return

        data = parse_body(self)

        if path == "/api/login":
            username = data.get("username", "").strip()
            password = data.get("password", "")
            u = db.get_user_by_username(username)
            if u and u["password"] == db.hash_password(password):
                sid = str(uuid.uuid4()); SESSIONS[sid] = u["id"]
                body = json.dumps({"ok": True, "role": u["role"]}, ensure_ascii=False).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Set-Cookie", f"session_id={sid}; Path=/; HttpOnly")
                self.end_headers(); self.wfile.write(body)
            else:
                json_response(self, {"error": "Неверный логин или пароль"}, 401)
            return

        if path == "/api/logout":
            cookies = self._cookies(); sid = cookies.get("session_id")
            if sid and sid in SESSIONS: del SESSIONS[sid]
            body = json.dumps({"ok": True}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Set-Cookie", "session_id=; Max-Age=0; Path=/")
            self.end_headers(); self.wfile.write(body)
            return

        if path == "/api/register":
            username = data.get("username", "").strip()
            password = data.get("password", "")
            email = data.get("email", "").strip()
            if not username or not password or not email:
                json_response(self, {"error": "Заполните все поля"}, 400); return
            if len(username) < 3:
                json_response(self, {"error": "Имя минимум 3 символа"}, 400); return
            if not is_valid_email(email):
                json_response(self, {"error": "Некорректный формат почты"}, 400); return
            if db.get_user_by_email(email):
                json_response(self, {"error": "Эта почта уже используется"}, 409); return
            ok = db.create_user(username, password, email)
            if ok: json_response(self, {"ok": True})
            else: json_response(self, {"error": "Пользователь уже существует"}, 409)
            return

        if path == "/api/update_profile":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            display_name = data.get("display_name", "").strip()
            bio = data.get("bio", "").strip()[:300]
            gender = data.get("gender", "").strip()
            birthdate = data.get("birthdate", "").strip()
            fav_genres = data.get("fav_genres", "").strip()
            if not display_name:
                json_response(self, {"error": "Имя не может быть пустым"}, 400); return
            db.update_profile(user["id"], display_name, bio, gender, birthdate, fav_genres)
            json_response(self, {"ok": True}); return

        if path == "/api/update_email":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            email = data.get("email", "").strip()
            if not is_valid_email(email):
                json_response(self, {"error": "Некорректный формат почты"}, 400); return
            existing = db.get_user_by_email(email)
            if existing and existing["id"] != user["id"]:
                json_response(self, {"error": "Эта почта уже используется"}, 409); return
            db.update_email(user["id"], email)
            json_response(self, {"ok": True}); return

        if path == "/api/update_display_name":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            dn = data.get("display_name", "").strip()
            if not dn: json_response(self, {"error": "Имя не может быть пустым"}, 400); return
            db.update_display_name(user["id"], dn)
            json_response(self, {"ok": True, "display_name": dn}); return

        if path == "/api/review":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            mid = data.get("movie_id"); content = data.get("content", "").strip()
            if not mid or not content: json_response(self, {"error": "Заполните все поля"}, 400); return
            db.add_review(user["id"], int(mid), content)
            json_response(self, {"ok": True}); return

        if path == "/api/review/update":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            rid = data.get("review_id"); content = data.get("content", "").strip()
            if not rid or not content: json_response(self, {"error": "Нет данных"}, 400); return
            review = db.get_review_by_id(int(rid))
            if not review: json_response(self, {"error": "Не найдено"}, 404); return
            if review["user_id"] != user["id"]:
                json_response(self, {"error": "Нельзя редактировать чужую рецензию"}, 403); return
            db.update_review(int(rid), content)
            json_response(self, {"ok": True}); return

        if path == "/api/review/delete":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            rid = data.get("review_id")
            if not rid: json_response(self, {"error": "Нет данных"}, 400); return
            review = db.get_review_by_id(int(rid))
            if not review: json_response(self, {"error": "Не найдено"}, 404); return
            if review["user_id"] != user["id"] and user["role"] != "admin":
                json_response(self, {"error": "Нельзя удалить чужую рецензию"}, 403); return
            db.delete_review(int(rid))
            json_response(self, {"ok": True}); return

        if path == "/api/rate":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            mid = data.get("movie_id"); score = data.get("score")
            if not mid or score is None: json_response(self, {"error": "Нет данных"}, 400); return
            score = int(score)
            if not (1 <= score <= 10): json_response(self, {"error": "Оценка от 1 до 10"}, 400); return
            db.set_rating(user["id"], int(mid), score)
            r = db.get_avg_rating(int(mid))
            json_response(self, {"ok": True, "avg": r["avg"], "cnt": r["cnt"]}); return

        if path == "/api/vote":
            if not user: json_response(self, {"error": "Необходима авторизация"}, 401); return
            rid = data.get("review_id"); vote = data.get("vote")
            if rid is None or vote is None: json_response(self, {"error": "Нет данных"}, 400); return
            counts = db.set_vote(user["id"], int(rid), int(vote))
            json_response(self, {"ok": True, **counts}); return

        if path == "/api/admin/add_movie":
            if not user or user["role"] != "admin":
                json_response(self, {"error": "Нет доступа"}, 403); return
            title = data.get("title", "").strip()
            if not title: json_response(self, {"error": "Название обязательно"}, 400); return
            year = data.get("release_year", "")
            db.add_movie(title, data.get("description","").strip(),
                         int(year) if year else None,
                         data.get("poster_url","").strip(),
                         data.get("genre","").strip() or None, user["id"])
            json_response(self, {"ok": True}); return

        if path == "/api/admin/update_movie":
            if not user or user["role"] != "admin":
                json_response(self, {"error": "Нет доступа"}, 403); return
            mid = data.get("movie_id"); title = data.get("title","").strip()
            if not mid or not title: json_response(self, {"error": "Нет данных"}, 400); return
            db.update_movie(int(mid), title, data.get("description","").strip(),
                            data.get("release_year") or None,
                            data.get("poster_url","").strip(),
                            data.get("genre","").strip() or None)
            json_response(self, {"ok": True}); return

        if path == "/api/admin/delete_movie":
            if not user or user["role"] != "admin":
                json_response(self, {"error": "Нет доступа"}, 403); return
            mid = data.get("movie_id")
            if not mid: json_response(self, {"error": "Нет id"}, 400); return
            db.delete_movie(int(mid))
            json_response(self, {"ok": True}); return

        json_response(self, {"error": "Not found"}, 404)

    def _serve_static(self, filename):
        filepath = os.path.join(STATIC_DIR, filename)
        if not os.path.isfile(filepath):
            html_response(self, b"404", 404); return
        ext = filename.rsplit(".", 1)[-1].lower()
        mime = {"css":"text/css","js":"application/javascript",
                "png":"image/png","jpg":"image/jpeg","jpeg":"image/jpeg",
                "gif":"image/gif","webp":"image/webp","ico":"image/x-icon"}.get(ext,"application/octet-stream")
        with open(filepath, "rb") as f: content = f.read()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers(); self.wfile.write(content)

if __name__ == "__main__":
    db.init_db()
    print("КиноМнение: http://localhost:8000")
    print("Админ: admin / admin1")
    HTTPServer(("0.0.0.0", 8000), KinoHandler).serve_forever()
