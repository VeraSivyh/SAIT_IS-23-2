import sqlite3, os, hashlib

DB_PATH = os.path.join(os.path.dirname(__file__), "database.db")

def hash_password(password):
    return hashlib.sha256(password.encode("utf-8")).hexdigest()

def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_conn(); c = conn.cursor()
    c.execute("""CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        display_name TEXT DEFAULT NULL,
        email TEXT DEFAULT NULL,
        avatar TEXT DEFAULT NULL,
        bio TEXT DEFAULT NULL,
        gender TEXT DEFAULT NULL,
        birthdate TEXT DEFAULT NULL,
        fav_genres TEXT DEFAULT NULL
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS movies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL, description TEXT,
        release_year INTEGER, poster_url TEXT,
        genre TEXT DEFAULT NULL,
        added_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL, movie_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (movie_id) REFERENCES movies(id)
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS ratings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL, movie_id INTEGER NOT NULL,
        score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 10),
        UNIQUE(user_id, movie_id)
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS review_votes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL, review_id INTEGER NOT NULL,
        vote INTEGER NOT NULL CHECK(vote IN (1, -1)),
        UNIQUE(user_id, review_id)
    )""")
    for col, table, dfn in [
        ('email','users','TEXT DEFAULT NULL'), ('avatar','users','TEXT DEFAULT NULL'),
        ('bio','users','TEXT DEFAULT NULL'), ('gender','users','TEXT DEFAULT NULL'),
        ('birthdate','users','TEXT DEFAULT NULL'), ('fav_genres','users','TEXT DEFAULT NULL'),
        ('genre','movies','TEXT DEFAULT NULL'), ('display_name','users','TEXT DEFAULT NULL'),
    ]:
        try: c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {dfn}")
        except: pass
    c.execute("SELECT id FROM users WHERE username='admin'")
    if not c.fetchone():
        c.execute("INSERT INTO users (username,password,role) VALUES (?,?,?)",("admin", hash_password("admin1"), "admin"))
    c.execute("SELECT COUNT(*) FROM movies")
    if c.fetchone()[0] == 0:
        sample = [
            ("Побег из Шоушенка","История о дружбе, надежде и свободе.",1994,
             "https://upload.wikimedia.org/wikipedia/ru/b/b3/Shawshank_redemption_poster.jpg","Драма",1),
            ("Крёстный отец","История мафиозной семьи Корлеоне.",1972,
             "https://upload.wikimedia.org/wikipedia/ru/3/33/The_Godfather_Poster.jpg","Криминал, Драма",1),
            ("Тёмный рыцарь","Бэтмен против Джокера.",2008,
             "https://upload.wikimedia.org/wikipedia/ru/1/1c/The_Dark_Knight_%282008_film%29.jpg","Боевик, Триллер",1),
        ]
        c.executemany("INSERT INTO movies (title,description,release_year,poster_url,genre,added_by) VALUES (?,?,?,?,?,?)", sample)
    conn.commit(); conn.close()


def get_user_by_id(uid):
    conn = get_conn()
    r = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    conn.close(); return dict(r) if r else None

def get_user_by_username(username):
    conn = get_conn()
    r = conn.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
    conn.close(); return dict(r) if r else None

def get_user_by_email(email):
    conn = get_conn()
    r = conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    conn.close(); return dict(r) if r else None

def create_user(username, password, email):
    conn = get_conn()
    try:
        conn.execute("INSERT INTO users (username,password,role,email) VALUES (?,?,?,?)",
                     (username, hash_password(password), "user", email))
        conn.commit(); return True
    except sqlite3.IntegrityError: return False
    finally: conn.close()

def update_profile(uid, display_name, bio, gender, birthdate, fav_genres):
    conn = get_conn()
    conn.execute("""UPDATE users SET display_name=?,bio=?,gender=?,birthdate=?,fav_genres=? WHERE id=?""",
                 (display_name, bio, gender, birthdate, fav_genres, uid))
    conn.commit(); conn.close()

def update_email(uid, email):
    conn = get_conn()
    conn.execute("UPDATE users SET email=? WHERE id=?", (email, uid))
    conn.commit(); conn.close()

def update_avatar(uid, avatar_filename):
    conn = get_conn()
    conn.execute("UPDATE users SET avatar=? WHERE id=?", (avatar_filename, uid))
    conn.commit(); conn.close()

def update_display_name(uid, display_name):
    conn = get_conn()
    conn.execute("UPDATE users SET display_name=? WHERE id=?", (display_name.strip(), uid))
    conn.commit(); conn.close()

def get_display_name(user):
    return user.get("display_name") or user.get("username","")


def get_movies(limit=None):
    conn = get_conn()
    sql = "SELECT * FROM movies ORDER BY created_at DESC"
    if limit: sql += f" LIMIT {int(limit)}"
    rows = conn.execute(sql).fetchall(); conn.close()
    return [dict(r) for r in rows]

def get_movie(mid):
    conn = get_conn()
    r = conn.execute("SELECT * FROM movies WHERE id=?", (mid,)).fetchone()
    conn.close(); return dict(r) if r else None

def get_genres():
    conn = get_conn()
    rows = conn.execute("SELECT genre FROM movies WHERE genre IS NOT NULL AND genre != ''").fetchall()
    conn.close()
    genres = set()
    for r in rows:
        for g in r["genre"].split(","):
            g = g.strip()
            if g: genres.add(g)
    return sorted(genres)

def add_movie(title, description, release_year, poster_url, genre, added_by):
    conn = get_conn()
    conn.execute("INSERT INTO movies (title,description,release_year,poster_url,genre,added_by) VALUES (?,?,?,?,?,?)",
                 (title, description, release_year, poster_url, genre, added_by))
    conn.commit(); conn.close()

def update_movie(mid, title, description, release_year, poster_url, genre):
    conn = get_conn()
    conn.execute("UPDATE movies SET title=?,description=?,release_year=?,poster_url=?,genre=? WHERE id=?",
                 (title, description, release_year, poster_url, genre, mid))
    conn.commit(); conn.close()

def delete_movie(mid):
    conn = get_conn()
    conn.execute("DELETE FROM ratings WHERE movie_id=?", (mid,))
    conn.execute("DELETE FROM review_votes WHERE review_id IN (SELECT id FROM reviews WHERE movie_id=?)", (mid,))
    conn.execute("DELETE FROM reviews WHERE movie_id=?", (mid,))
    conn.execute("DELETE FROM movies WHERE id=?", (mid,))
    conn.commit(); conn.close()


def get_reviews_for_movie(movie_id):
    conn = get_conn()
    rows = conn.execute("""
        SELECT r.id, r.content, r.created_at, r.edited,
               COALESCE(u.display_name, u.username) AS username,
               u.id AS user_id, u.avatar,
               COALESCE(SUM(CASE WHEN v.vote=1 THEN 1 ELSE 0 END),0) AS likes,
               COALESCE(SUM(CASE WHEN v.vote=-1 THEN 1 ELSE 0 END),0) AS dislikes
        FROM reviews r JOIN users u ON r.user_id=u.id
        LEFT JOIN review_votes v ON v.review_id=r.id
        WHERE r.movie_id=? GROUP BY r.id ORDER BY r.created_at DESC
    """, (movie_id,)).fetchall()
    conn.close(); return [dict(r) for r in rows]

def get_recent_reviews(limit=10):
    conn = get_conn()
    rows = conn.execute("""
        SELECT r.id, r.content, r.created_at,
               COALESCE(u.display_name, u.username) AS username,
               m.title AS movie_title, m.id AS movie_id
        FROM reviews r JOIN users u ON r.user_id=u.id
        JOIN movies m ON r.movie_id=m.id
        ORDER BY r.created_at DESC LIMIT ?
    """, (limit,)).fetchall()
    conn.close(); return [dict(r) for r in rows]

def get_reviews_by_user(user_id):
    conn = get_conn()
    rows = conn.execute("""
        SELECT r.id, r.content, r.created_at,
               m.title AS movie_title, m.id AS movie_id,
               ROUND(AVG(rt.score),1) AS movie_avg_rating,
               COALESCE(SUM(CASE WHEN v.vote=1 THEN 1 ELSE 0 END),0) AS likes,
               COALESCE(SUM(CASE WHEN v.vote=-1 THEN 1 ELSE 0 END),0) AS dislikes
        FROM reviews r JOIN movies m ON r.movie_id=m.id
        LEFT JOIN ratings rt ON rt.movie_id=m.id
        LEFT JOIN review_votes v ON v.review_id=r.id
        WHERE r.user_id=? GROUP BY r.id ORDER BY r.created_at DESC
    """, (user_id,)).fetchall()
    conn.close(); return [dict(r) for r in rows]

def get_review_count_by_user(uid):
    conn = get_conn()
    r = conn.execute("SELECT COUNT(*) AS cnt FROM reviews WHERE user_id=?", (uid,)).fetchone()
    conn.close(); return r["cnt"] if r else 0

def add_review(user_id, movie_id, content):
    conn = get_conn()
    existing = conn.execute(
        "SELECT id FROM reviews WHERE user_id=? AND movie_id=?",
        (user_id, movie_id)
    ).fetchone()
    if existing:
        conn.execute(
            "UPDATE reviews SET content=?, edited=1, created_at=CURRENT_TIMESTAMP WHERE id=?",
            (content, existing["id"])
        )
    else:
        conn.execute(
            "INSERT INTO reviews (user_id, movie_id, content, edited) VALUES (?,?,?,0)",
            (user_id, movie_id, content)
        )
    conn.commit(); conn.close()

def get_review_by_id(rid):
    conn = get_conn()
    r = conn.execute("SELECT * FROM reviews WHERE id=?", (rid,)).fetchone()
    conn.close(); return dict(r) if r else None

def update_review(rid, content):
    conn = get_conn()
    conn.execute("UPDATE reviews SET content=?, edited=1 WHERE id=?", (content, rid))
    conn.commit(); conn.close()

def delete_review(rid):
    conn = get_conn()
    conn.execute("DELETE FROM review_votes WHERE review_id=?", (rid,))
    conn.execute("DELETE FROM reviews WHERE id=?", (rid,))
    conn.commit(); conn.close()


def get_avg_rating(movie_id):
    conn = get_conn()
    r = conn.execute("SELECT ROUND(AVG(score),1) AS avg, COUNT(*) AS cnt FROM ratings WHERE movie_id=?",
                     (movie_id,)).fetchone()
    conn.close(); return dict(r) if r else {"avg": None, "cnt": 0}

def set_rating(user_id, movie_id, score):
    conn = get_conn()
    conn.execute("""INSERT INTO ratings (user_id,movie_id,score) VALUES (?,?,?)
        ON CONFLICT(user_id,movie_id) DO UPDATE SET score=excluded.score""",
                 (user_id, movie_id, score))
    conn.commit(); conn.close()

def get_user_rating(user_id, movie_id):
    conn = get_conn()
    r = conn.execute("SELECT score FROM ratings WHERE user_id=? AND movie_id=?", (user_id,movie_id)).fetchone()
    conn.close(); return r["score"] if r else None


def set_vote(user_id, review_id, vote):
    conn = get_conn()
    ex = conn.execute("SELECT vote FROM review_votes WHERE user_id=? AND review_id=?",
                      (user_id,review_id)).fetchone()
    if ex:
        if ex["vote"] == vote:
            conn.execute("DELETE FROM review_votes WHERE user_id=? AND review_id=?", (user_id,review_id))
        else:
            conn.execute("UPDATE review_votes SET vote=? WHERE user_id=? AND review_id=?", (vote,user_id,review_id))
    else:
        conn.execute("INSERT INTO review_votes (user_id,review_id,vote) VALUES (?,?,?)", (user_id,review_id,vote))
    conn.commit()
    r = conn.execute("""SELECT COALESCE(SUM(CASE WHEN vote=1 THEN 1 ELSE 0 END),0) AS likes,
               COALESCE(SUM(CASE WHEN vote=-1 THEN 1 ELSE 0 END),0) AS dislikes
        FROM review_votes WHERE review_id=?""", (review_id,)).fetchone()
    conn.close(); return dict(r)
