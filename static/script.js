const GENRES = ["Драма","Комедия","Боевик","Триллер","Ужасы","Фантастика",
                "Фэнтези","Мелодрама","Анимация","Документальный","Криминал",
                "Приключения","Исторический","Биография","Мюзикл","Вестерн","Аниме"];

let currentUser = null;

function escHtml(s) {
    if (!s) return "";
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
                    .replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}
function truncate(s, n) { return s && s.length > n ? s.slice(0,n)+"…" : (s||""); }
function formatDate(s) { return s ? s.replace("T"," ").slice(0,16) : ""; }
function showMsg(el, text, isErr) {
    el.innerHTML = `<div class="${isErr?'msg-error':'msg-ok'}">${escHtml(text)}</div>`;
}

async function fetchCurrentUser() {
    try {
        const r = await fetch("/api/me");
        currentUser = r.ok ? await r.json() : null;
    } catch { currentUser = null; }
    return currentUser;
}

async function apiPost(url, data) {
    const r = await fetch(url, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify(data)
    });
    return r.json();
}

function avatarUrl(avatar) {
    return avatar ? `/static/avatars/${avatar}` : null;
}

function avatarHtml(avatar, name, size=36) {
    const url = avatarUrl(avatar);
    if (url) return `<img src="${url}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:3px;border:1px solid #8fbc8f;vertical-align:middle;" onerror="this.style.display='none'">`;
    return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;background:#ddd;border:1px solid #8fbc8f;border-radius:3px;font-size:${Math.floor(size*0.5)}px;vertical-align:middle;">🎬</span>`;
}

function buildGenreCheckboxes(containerId, selectedGenres=[]) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = GENRES.map(g => {
        const checked = selectedGenres.includes(g) ? "checked" : "";
        return `<label><input type="checkbox" value="${g}" ${checked}> ${g}</label>`;
    }).join("");
}

function getCheckedGenres(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return "";
    return [...el.querySelectorAll("input[type=checkbox]:checked")].map(c => c.value).join(", ");
}

function buildNav(user) {
    const nav = document.getElementById("nav");
    if (!nav) return;
    let html = `<a href="/">Главная</a><span class="sep">|</span>
                <a href="/films.html">Фильмы</a><span class="sep">|</span>`;
    if (user) {
        html += `<a href="/profile.html">Мой профиль</a><span class="sep">|</span>`;
        if (user.role === "admin") html += `<a href="/admin.html">Админка</a><span class="sep">|</span>`;
        html += `<a href="#" id="logout-link">Выйти</a>`;
    } else {
        html += `<a href="/login.html">Войти</a><span class="sep">|</span><a href="/register.html">Регистрация</a>`;
    }
    nav.innerHTML = html;
    const ll = document.getElementById("logout-link");
    if (ll) ll.addEventListener("click", async e => {
        e.preventDefault(); await apiPost("/api/logout", {}); window.location.href = "/";
    });
}

async function initIndex() {
    const user = await fetchCurrentUser();
    buildNav(user);

    const mc = document.getElementById("movies-list");
    try {
        const movies = await fetch("/api/movies").then(r=>r.json());
        if (!movies.length) { mc.innerHTML='<p class="no-items">Фильмов пока нет.</p>'; }
        else {
            mc.innerHTML = movies.map(m => {
                const poster = m.poster_url
                    ? `<img class="movie-poster-small" src="${escHtml(m.poster_url)}" alt="${escHtml(m.title)}" onerror="this.parentNode.innerHTML='<div class=&quot;movie-poster-small-placeholder&quot;>Нет постера</div>'">`
                    : `<div class="movie-poster-small-placeholder">Нет постера</div>`;
                const rating = m.avg_rating ? `⭐ ${m.avg_rating}/10 (${m.rating_count} оц.)` : "Нет оценок";
                return `<div class="movie-item">${poster}
                    <div class="movie-info-small">
                        <div><a href="/movie.html?id=${m.id}">${escHtml(m.title)}</a></div>
                        <div class="movie-year">${m.release_year||"—"}</div>
                        <div class="movie-rating-small">${rating}</div>
                        <div class="movie-desc-small">${truncate(escHtml(m.description),100)}</div>
                    </div></div>`;
            }).join("");
        }
    } catch { mc.innerHTML='<p class="no-items">Ошибка загрузки.</p>'; }

    const rc = document.getElementById("recent-reviews");
    try {
        const reviews = await fetch("/api/recent_reviews").then(r=>r.json());
        if (!reviews.length) { rc.innerHTML='<p class="no-items">Рецензий пока нет.</p>'; }
        else rc.innerHTML = reviews.map(r=>`
            <div class="recent-review-item">
                <span class="rv-user">${escHtml(r.username)}</span> о
                <a class="rv-movie" href="/movie.html?id=${r.movie_id}">${escHtml(r.movie_title)}</a>:
                <div class="rv-snippet">${truncate(escHtml(r.content),80)}</div>
            </div>`).join("");
    } catch { rc.innerHTML='<p class="no-items">Ошибка.</p>'; }
}

async function initMovie() {
    const user = await fetchCurrentUser();
    buildNav(user);
    const params = new URLSearchParams(window.location.search);
    const movieId = params.get("id");
    if (!movieId) { document.getElementById("movie-content").innerHTML="<p>Фильм не указан.</p>"; return; }

    let movie;
    try {
        movie = await fetch(`/api/movie?id=${movieId}`).then(r=>r.json());
        if (movie.error) { document.getElementById("movie-content").innerHTML="<p>Фильм не найден.</p>"; return; }
    } catch { document.getElementById("movie-content").innerHTML="<p>Ошибка загрузки.</p>"; return; }

    document.title = movie.title + " — КиноМнение";
    const pb = document.getElementById("movie-poster-wrap");
    pb.innerHTML = movie.poster_url
        ? `<img id="movie-poster-big" src="${escHtml(movie.poster_url)}" alt="${escHtml(movie.title)}" onerror="this.outerHTML='<div id=&quot;movie-poster-placeholder&quot;>Нет постера</div>'">`
        : `<div id="movie-poster-placeholder">Нет постера</div>`;
    document.getElementById("movie-title").textContent = movie.title;
    document.getElementById("movie-year").textContent = movie.release_year ? `Год: ${movie.release_year}` : "";
    document.getElementById("movie-description").textContent = movie.description||"";

    let userRating = movie.user_rating||0, avgRating=movie.avg_rating, ratingCount=movie.rating_count;
    const starsEl=document.getElementById("stars");
    const ratingInfo=document.getElementById("rating-info");
    const userRatingInfo=document.getElementById("user-rating-info");

    function renderStars(hl) {
        starsEl.innerHTML="";
        for (let i=1;i<=10;i++) {
            const s=document.createElement("span");
            s.className="star"+(i<=hl?" filled":""); s.textContent="★"; s.dataset.val=i;
            if (user) {
                s.addEventListener("mouseenter",()=>document.querySelectorAll(".star").forEach(st=>st.classList.toggle("hover",parseInt(st.dataset.val)<=i)));
                s.addEventListener("mouseleave",()=>document.querySelectorAll(".star").forEach(st=>st.classList.remove("hover")));
                s.addEventListener("click",async()=>{
                    const res=await apiPost("/api/rate",{movie_id:parseInt(movieId),score:i});
                    if(res.ok){userRating=i;avgRating=res.avg;ratingCount=res.cnt;renderStars(userRating);
                        ratingInfo.textContent=`Средний рейтинг: ${avgRating||"—"}/10 (${ratingCount} оценок)`;
                        userRatingInfo.textContent=`Ваша оценка: ${userRating}/10`;}
                });
            } else s.style.cursor="default";
            starsEl.appendChild(s);
        }
    }
    renderStars(userRating);
    ratingInfo.textContent=`Средний рейтинг: ${avgRating||"—"}/10 (${ratingCount} оценок)`;
    userRatingInfo.textContent=user&&userRating?`Ваша оценка: ${userRating}/10`:(!user?"Войдите, чтобы поставить оценку.":"");

    const rfb=document.getElementById("review-form-block");
    const msgDiv=document.getElementById("review-msg");

    // ID рецензии при редактировании (null = новая рецензия)
    let editingReviewId = null;

    if (user) {
        const existingReviews = await fetch(`/api/reviews?movie_id=${movieId}`).then(r=>r.json());
        let myReview = existingReviews.find(r => r.user_id === user.id) || null;

        if (myReview) {
            rfb.style.display="none";
        } else {
            rfb.style.display="block";
        }

        document.getElementById("review-submit-btn").addEventListener("click",async()=>{
            const content=document.getElementById("review-text").value.trim();
            if(!content){showMsg(msgDiv,"Напишите текст рецензии.",true);return;}

            let res;
            if (editingReviewId !== null) {
                // Редактирование существующей рецензии
                res = await apiPost("/api/review/update", {review_id: editingReviewId, content});
            } else {
                // Новая рецензия
                res = await apiPost("/api/review", {movie_id: parseInt(movieId), content});
            }

            if(res.ok){
                showMsg(msgDiv, editingReviewId !== null ? "Рецензия изменена!" : "Рецензия добавлена!", false);
                rfb.style.display="none";
                document.getElementById("review-text").value = "";
                document.getElementById("review-submit-btn").textContent = "Отправить рецензию";
                editingReviewId = null;
                myReview = {content};
                loadReviews();
            }
            else showMsg(msgDiv,res.error||"Ошибка.",true);
        });
    } else {
        rfb.innerHTML='<p style="font-size:13px;"><a href="/login.html">Войдите</a>, чтобы написать рецензию.</p>';
    }

    async function loadReviews() {
        const container=document.getElementById("reviews-list");
        container.innerHTML='<p class="loading">Загрузка...</p>';
        const reviews=await fetch(`/api/reviews?movie_id=${movieId}`).then(r=>r.json());
        if(!reviews.length){container.innerHTML='<p class="no-items">Рецензий пока нет. Будьте первым!</p>';return;}
        container.innerHTML=reviews.map(rv=>{
            const isOwner=user&&user.id===rv.user_id;
            const isAdmin=user&&user.role==="admin";
            const voteBtns=user
                ?`<button class="vote-btn" data-id="${rv.id}" data-vote="1">👍 <span class="likes-count">${rv.likes}</span></button>
                  <button class="vote-btn" data-id="${rv.id}" data-vote="-1">👎 <span class="dislikes-count">${rv.dislikes}</span></button>`
                :`<span class="vote-count">👍 ${rv.likes} 👎 ${rv.dislikes}</span>`;
            let manageBtns="";
            if(isOwner) manageBtns+=`<button class="vote-btn edit-review-btn" data-id="${rv.id}" data-content="${escHtml(rv.content)}" style="margin-left:8px;">✏️</button>`;
            if(isOwner||isAdmin) manageBtns+=`<button class="vote-btn delete-review-btn" data-id="${rv.id}" style="margin-left:4px;border-color:#cc0000;background:#ffcccc;">🗑️</button>`;
            const avHtml=avatarHtml(rv.avatar, rv.username, 36);
            return `<div class="review-card" id="review-${rv.id}">
                <div class="review-header">
                    <span>${avHtml} <a href="/user.html?id=${rv.user_id}" style="font-weight:bold;color:#000080;">${escHtml(rv.username)}</a></span>
                    <span class="review-date">${formatDate(rv.created_at)}</span>
                </div>
                <div class="review-content">${escHtml(rv.content)}${rv.edited ? '&nbsp;&nbsp;&nbsp;<span style="font-size:11px;color:#888;font-style:italic;">изменено</span>' : ''}</div>
                <div class="vote-btns">${voteBtns}${manageBtns}</div>
            </div>`;
        }).join("");

        container.querySelectorAll(".vote-btn[data-vote]").forEach(btn=>{
            btn.addEventListener("click",async()=>{
                const rid=parseInt(btn.dataset.id),vote=parseInt(btn.dataset.vote);
                const res=await apiPost("/api/vote",{review_id:rid,vote});
                if(res.ok){const c=document.getElementById(`review-${rid}`);
                    c.querySelector(".likes-count").textContent=res.likes;
                    c.querySelector(".dislikes-count").textContent=res.dislikes;}
            });
        });

        container.querySelectorAll(".edit-review-btn").forEach(btn=>{
            btn.addEventListener("click",()=>{
                editingReviewId = parseInt(btn.dataset.id);
                document.getElementById("review-text").value = btn.dataset.content;
                document.getElementById("review-submit-btn").textContent = "Сохранить изменения";
                msgDiv.innerHTML = "";
                rfb.style.display = "block";
                rfb.scrollIntoView({behavior:"smooth"});
            });
        });

        container.querySelectorAll(".delete-review-btn").forEach(btn=>{
            btn.addEventListener("click",async()=>{
                if(!confirm("Удалить рецензию?")) return;
                const res=await apiPost("/api/review/delete",{review_id:parseInt(btn.dataset.id)});
                if(res.ok) loadReviews();
            });
        });
    }
    loadReviews();
}

async function initLogin() {
    const user=await fetchCurrentUser(); buildNav(user);
    if(user){window.location.href="/";return;}
    document.getElementById("login-btn").addEventListener("click",async()=>{
        const username=document.getElementById("login-username").value.trim();
        const password=document.getElementById("login-password").value;
        const md=document.getElementById("login-msg");
        if(!username||!password){showMsg(md,"Заполните все поля.",true);return;}
        const res=await apiPost("/api/login",{username,password});
        if(res.ok) window.location.href=res.role==="admin"?"/admin.html":"/";
        else showMsg(md,res.error||"Ошибка.",true);
    });
    document.getElementById("login-password").addEventListener("keydown",e=>{if(e.key==="Enter")document.getElementById("login-btn").click();});
}

async function initRegister() {
    const user=await fetchCurrentUser(); buildNav(user);
    if(user){window.location.href="/";return;}
    document.getElementById("reg-btn").addEventListener("click",async()=>{
        const username=document.getElementById("reg-username").value.trim();
        const email=document.getElementById("reg-email").value.trim();
        const password=document.getElementById("reg-password").value;
        const password2=document.getElementById("reg-password2").value;
        const md=document.getElementById("reg-msg");
        if(!username||!password||!email){showMsg(md,"Заполните все поля.",true);return;}
        if(password.length < 8){showMsg(md,"Пароль должен быть не менее 8 символов.",true);return;}
        if(password!==password2){showMsg(md,"Пароли не совпадают.",true);return;}
        const res=await apiPost("/api/register",{username,password,email});
        if(res.ok){showMsg(md,"Регистрация успешна! Войдите.",false);setTimeout(()=>window.location.href="/login.html",1500);}
        else showMsg(md,res.error||"Ошибка.",true);
    });
}

async function initFilms() {
    const user=await fetchCurrentUser(); buildNav(user);
    let allMovies=[], currentSort="rating", currentGenre=null;

    try {
        allMovies=await fetch("/api/movies").then(r=>r.json());
        for(const m of allMovies){
            const r=await fetch(`/api/movie?id=${m.id}`).then(r=>r.json());
            m.avg_rating=r.avg_rating; m.rating_count=r.rating_count;
        }
    } catch { document.getElementById("films-list").innerHTML='<p class="no-items">Ошибка.</p>'; return; }

    function getMovieGenres(m) {
        if(!m.genre) return [];
        return m.genre.split(",").map(g=>g.trim()).filter(Boolean);
    }

    function loadGenres() {
        const used=new Set();
        allMovies.forEach(m=>getMovieGenres(m).forEach(g=>used.add(g)));
        const available=GENRES.filter(g=>used.has(g));
        const sidebar=document.getElementById("genre-sidebar");
        const mkStyle=active=>`cursor:pointer;padding:4px 6px;margin-bottom:3px;border:1px solid #8fbc8f;background:${active?"#90ee90":"#f0f0f0"};font-size:13px;color:#000;`;
        sidebar.innerHTML=`<div class="genre-link" data-genre="" style="${mkStyle(currentGenre===null)}">Все жанры</div>`+
            available.map(g=>`<div class="genre-link" data-genre="${escHtml(g)}" style="${mkStyle(currentGenre===g)}">${escHtml(g)}</div>`).join("");
        sidebar.querySelectorAll(".genre-link").forEach(el=>el.addEventListener("click",()=>{
            currentGenre=el.dataset.genre||null; loadGenres(); applyFilters();
        }));
    }

    function sortMovies(arr,sort) {
        const a=[...arr];
        if(sort==="rating") a.sort((a,b)=>(b.avg_rating||0)-(a.avg_rating||0));
        else if(sort==="az") a.sort((a,b)=>a.title.localeCompare(b.title,"ru"));
        return a;
    }

    function declMovie(n){const m=n%10,c=n%100;if(m===1&&c!==11)return"фильм";if([2,3,4].includes(m)&&![12,13,14].includes(c))return"фильма";return"фильмов";}

    function renderMovies(movies) {
        const container=document.getElementById("films-list");
        const stats=document.getElementById("search-stats");
        document.getElementById("films-box-title").textContent=`Список фильмов (${movies.length})`;
        if(!movies.length){container.innerHTML='<p class="no-items">Ничего не найдено.</p>';stats.textContent="Найдено: 0 фильмов";return;}
        stats.textContent=`Найдено: ${movies.length} ${declMovie(movies.length)}`;
        container.innerHTML=movies.map(m=>{
            const poster=m.poster_url
                ?`<img class="movie-poster-small" src="${escHtml(m.poster_url)}" alt="${escHtml(m.title)}" onerror="this.parentNode.innerHTML='<div class=&quot;movie-poster-small-placeholder&quot;>Нет постера</div>'">`
                :`<div class="movie-poster-small-placeholder">Нет постера</div>`;
            const rating=m.avg_rating?`⭐ ${m.avg_rating}/10 <span style="color:#777">(${m.rating_count} оц.)</span>`:'<span style="color:#999">Нет оценок</span>';
            const genres=getMovieGenres(m).map(g=>`<span style="font-size:11px;background:#e8f5e8;border:1px solid #8fbc8f;padding:1px 6px;margin:1px;display:inline-block;">${escHtml(g)}</span>`).join("");
            return `<div class="movie-item">${poster}
                <div class="movie-info-small">
                    <div><a href="/movie.html?id=${m.id}">${escHtml(m.title)}</a></div>
                    <div class="movie-year">${m.release_year||"—"} ${genres}</div>
                    <div class="movie-rating-small">${rating}</div>
                    <div class="movie-desc-small">${truncate(escHtml(m.description),120)}</div>
                </div></div>`;
        }).join("");
    }

    function applyFilters() {
        const query=document.getElementById("search-input").value.trim().toLowerCase();
        let result=allMovies;
        if(currentGenre) result=result.filter(m=>getMovieGenres(m).includes(currentGenre));
        if(query) result=result.filter(m=>m.title.toLowerCase().includes(query)||(m.description||"").toLowerCase().includes(query));
        renderMovies(sortMovies(result,currentSort));
    }

    document.getElementById("search-btn").addEventListener("click",applyFilters);
    document.getElementById("search-input").addEventListener("keydown",e=>{if(e.key==="Enter")applyFilters();});
    document.getElementById("search-input").addEventListener("input",applyFilters);
    document.getElementById("reset-btn").addEventListener("click",()=>{
        document.getElementById("search-input").value=""; currentGenre=null; loadGenres(); applyFilters();
    });
    document.querySelectorAll(".sort-link").forEach(link=>link.addEventListener("click",e=>{
        e.preventDefault(); currentSort=link.dataset.sort;
        document.querySelectorAll(".sort-link").forEach(l=>l.style.fontWeight="normal");
        link.style.fontWeight="bold"; applyFilters();
    }));

    loadGenres();
    renderMovies(sortMovies(allMovies,currentSort));
    document.getElementById("search-stats").textContent=`Всего фильмов: ${allMovies.length}`;
}

async function initProfile() {
    const user=await fetchCurrentUser(); buildNav(user);
    if(!user){window.location.href="/login.html";return;}

    const data=await fetch("/api/profile").then(r=>r.json());

    function renderAvatar(avatar) {
        const url=avatarUrl(avatar);
        const placeholder=document.getElementById("avatar-placeholder");
        if(placeholder) placeholder.outerHTML= url
            ? `<img id="avatar-img" src="${url}" onerror="this.outerHTML='<div id=&quot;avatar-placeholder&quot; style=&quot;width:130px;height:130px;background:#ddd;border:3px solid #8fbc8f;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:48px;&quot;>🎬</div>'">`
            : `<div id="avatar-placeholder" style="width:130px;height:130px;background:#ddd;border:3px solid #8fbc8f;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:48px;">🎬</div>`;
        const existing=document.getElementById("avatar-img");
        if(existing && url) existing.src=url;
    }
    renderAvatar(data.avatar);

    document.getElementById("avatar-input").addEventListener("change",async(e)=>{
        const file=e.target.files[0]; if(!file) return;
        const md=document.getElementById("avatar-msg");
        md.textContent="Загрузка...";
        const fd=new FormData(); fd.append("avatar",file);
        const r=await fetch("/api/upload_avatar",{method:"POST",body:fd});
        const res=await r.json();
        if(res.ok){md.textContent="Фото обновлено!"; renderAvatar(res.avatar);}
        else md.textContent=res.error||"Ошибка.";
    });

    document.getElementById("profile-name").textContent=data.display_name;
    document.getElementById("pf-gender").textContent=data.gender||"—";
    document.getElementById("pf-birthdate").textContent=data.birthdate||"—";
    document.getElementById("pf-email").textContent=data.email||"—";
    document.getElementById("pf-bio").textContent=data.bio||"—";
    const favEl=document.getElementById("pf-fav-genres");
    if(data.fav_genres){
        favEl.innerHTML=data.fav_genres.split(",").map(g=>`<span class="genre-tag">${escHtml(g.trim())}</span>`).join("");
    } else { favEl.textContent="—"; }

    document.getElementById("edit-profile-btn").addEventListener("click",()=>{
        const bl=document.getElementById("edit-profile-block");
        bl.style.display=bl.style.display==="none"?"block":"none";
        document.getElementById("ep-name").value=data.display_name;
        document.getElementById("ep-gender").value=data.gender||"";
        document.getElementById("ep-birthdate").value=data.birthdate||"";
        document.getElementById("ep-email").value=data.email||"";
        document.getElementById("ep-bio").value=data.bio||"";
        document.getElementById("bio-counter").textContent=(data.bio||"").length;
        const selGenres=data.fav_genres?data.fav_genres.split(",").map(g=>g.trim()):[];
        buildGenreCheckboxes("ep-genres-list",selGenres);
    });

    document.getElementById("ep-bio").addEventListener("input",function(){
        document.getElementById("bio-counter").textContent=this.value.length;
    });

    document.getElementById("cancel-profile-btn").addEventListener("click",()=>{
        document.getElementById("edit-profile-block").style.display="none";
        document.getElementById("edit-profile-msg").innerHTML="";
    });

    document.getElementById("save-profile-btn").addEventListener("click",async()=>{
        const md=document.getElementById("edit-profile-msg");
        const display_name=document.getElementById("ep-name").value.trim();
        const bio=document.getElementById("ep-bio").value.trim();
        const gender=document.getElementById("ep-gender").value;
        const birthdate=document.getElementById("ep-birthdate").value;
        const fav_genres=getCheckedGenres("ep-genres-list");
        const email=document.getElementById("ep-email").value.trim();
        if(!display_name){showMsg(md,"Имя не может быть пустым.",true);return;}
        const res=await apiPost("/api/update_profile",{display_name,bio,gender,birthdate,fav_genres});
        if(!res.ok){showMsg(md,res.error||"Ошибка.",true);return;}
        if(email && email!==data.email){
            const er=await apiPost("/api/update_email",{email});
            if(!er.ok){showMsg(md,er.error||"Ошибка почты.",true);return;}
            data.email=email; document.getElementById("pf-email").textContent=email;
        }
        data.display_name=display_name; data.bio=bio; data.gender=gender; data.birthdate=birthdate; data.fav_genres=fav_genres;
        document.getElementById("profile-name").textContent=display_name;
        document.getElementById("pf-gender").textContent=gender||"—";
        document.getElementById("pf-birthdate").textContent=birthdate||"—";
        document.getElementById("pf-bio").textContent=bio||"—";
        favEl.innerHTML=fav_genres?fav_genres.split(",").map(g=>`<span class="genre-tag">${escHtml(g.trim())}</span>`).join(""):"—";
        document.getElementById("edit-profile-block").style.display="none";
        showMsg(document.getElementById("name-msg-outer"),"Профиль обновлён!",false);
    });

    const reviews=await fetch("/api/my_reviews").then(r=>r.json());
    const rc=document.getElementById("profile-reviews-list");
    if(!reviews.length){rc.innerHTML='<p class="no-items">Вы ещё не написали ни одной рецензии.</p>';return;}
    rc.innerHTML=reviews.map(rv=>{
        const rating=rv.movie_avg_rating?`⭐ ${rv.movie_avg_rating}/10`:"нет оценок";
        return `<div style="padding:8px 0;border-bottom:1px solid #ccc;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
                <span style="font-weight:bold;"><a href="/movie.html?id=${rv.movie_id}">${escHtml(rv.movie_title)}</a></span>
                <span style="font-size:12px;color:#555;">${rating}</span>
            </div>
            <div style="font-size:12px;color:#555;margin-top:2px;">${formatDate(rv.created_at)}</div>
            <div style="margin-top:4px;font-size:13px;">${truncate(escHtml(rv.content),120)}
                &nbsp;<a href="/movie.html?id=${rv.movie_id}" style="font-size:12px;">читать →</a>
            </div>
        </div>`;
    }).join("");
}

async function initUser() {
    const user=await fetchCurrentUser(); buildNav(user);
    const params=new URLSearchParams(window.location.search);
    const uid=params.get("id");
    if(!uid){document.body.innerHTML+="<p>Пользователь не указан.</p>";return;}

    if(user && user.id===parseInt(uid)){window.location.href="/profile.html";return;}

    const data=await fetch(`/api/profile?id=${uid}`).then(r=>r.json());
    if(data.error){document.getElementById("profile-reviews-list").innerHTML="<p>Пользователь не найден.</p>";return;}

    document.title=`${data.display_name} — КиноМнение`;
    document.getElementById("user-box-title").textContent=`👤 ${data.display_name}`;
    document.getElementById("reviews-box-title").textContent=`📝 Рецензии ${data.display_name}`;
    document.getElementById("profile-name").textContent=data.display_name;
    document.getElementById("pf-gender").textContent=data.gender||"—";
    document.getElementById("pf-birthdate").textContent=data.birthdate||"—";
    document.getElementById("pf-bio").textContent=data.bio||"—";

    const ab=document.getElementById("avatar-block");
    const url=avatarUrl(data.avatar);
    ab.innerHTML=url
        ?`<img id="avatar-img" src="${url}" onerror="this.outerHTML='<div id=&quot;avatar-placeholder&quot;>🎬</div>'">`
        :`<div id="avatar-placeholder" style="width:130px;height:130px;background:#ddd;border:3px solid #8fbc8f;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:48px;">🎬</div>`;

    const favEl=document.getElementById("pf-fav-genres");
    if(data.fav_genres) favEl.innerHTML=data.fav_genres.split(",").map(g=>`<span class="genre-tag">${escHtml(g.trim())}</span>`).join("");
    else favEl.textContent="—";

    const reviews=await fetch(`/api/my_reviews?user_id=${uid}`).then(r=>r.json());
    const rc=document.getElementById("profile-reviews-list");
    if(!reviews.length){rc.innerHTML='<p class="no-items">Пользователь ещё не написал рецензий.</p>';return;}
    rc.innerHTML=reviews.map(rv=>{
        const rating=rv.movie_avg_rating?`⭐ ${rv.movie_avg_rating}/10`:"нет оценок";
        return `<div style="padding:8px 0;border-bottom:1px solid #ccc;">
            <div style="display:flex;justify-content:space-between;">
                <span style="font-weight:bold;"><a href="/movie.html?id=${rv.movie_id}">${escHtml(rv.movie_title)}</a></span>
                <span style="font-size:12px;color:#555;">${rating}</span>
            </div>
            <div style="font-size:12px;color:#555;">${formatDate(rv.created_at)}</div>
            <div style="margin-top:4px;font-size:13px;">${truncate(escHtml(rv.content),150)}
                &nbsp;<a href="/movie.html?id=${rv.movie_id}" style="font-size:12px;">читать →</a>
            </div>
        </div>`;
    }).join("");
}

async function initMyReviews() {
    const user=await fetchCurrentUser(); buildNav(user);
    if(!user){window.location.href="/login.html";return;}

    document.getElementById("my-edit-cancel").addEventListener("click",()=>document.getElementById("my-review-edit-modal").style.display="none");
    document.getElementById("my-edit-save").addEventListener("click",async()=>{
        const rid=document.getElementById("my-edit-id").value;
        const content=document.getElementById("my-edit-text").value.trim();
        const md=document.getElementById("my-edit-msg");
        if(!content){showMsg(md,"Текст пустой.",true);return;}
        const res=await apiPost("/api/review/update",{review_id:parseInt(rid),content});
        if(res.ok){document.getElementById("my-review-edit-modal").style.display="none";loadMyReviews();}
        else showMsg(md,res.error||"Ошибка.",true);
    });

    async function loadMyReviews() {
        const container=document.getElementById("my-reviews-list");
        const titleEl=document.getElementById("my-reviews-title");
        container.innerHTML='<p class="loading">Загрузка...</p>';
        const reviews=await fetch("/api/my_reviews").then(r=>r.json());
        titleEl.textContent=`Все мои рецензии (${reviews.length})`;
        if(!reviews.length){container.innerHTML='<p class="no-items">Рецензий пока нет.<br><a href="/films.html">Перейти к фильмам →</a></p>';return;}
        container.innerHTML=reviews.map(rv=>`
            <div class="review-card" id="myreview-${rv.id}">
                <div class="review-header">
                    <span class="review-author">🎬 <a href="/movie.html?id=${rv.movie_id}">${escHtml(rv.movie_title)}</a></span>
                    <span class="review-date">${formatDate(rv.created_at)}</span>
                </div>
                <div class="review-content">${escHtml(rv.content)}</div>
                <div class="vote-btns" style="margin-top:6px;">
                    <span class="vote-count">👍 ${rv.likes} &nbsp; 👎 ${rv.dislikes}</span>
                    <button class="vote-btn my-edit-btn" data-id="${rv.id}" data-content="${escHtml(rv.content)}" data-movie="${escHtml(rv.movie_title)}" style="margin-left:10px;">✏️ Изменить</button>
                    <button class="vote-btn my-delete-btn" data-id="${rv.id}" style="margin-left:4px;border-color:#cc0000;background:#ffcccc;">🗑️ Удалить</button>
                </div>
            </div>`).join("");
        container.querySelectorAll(".my-edit-btn").forEach(btn=>btn.addEventListener("click",()=>{
            document.getElementById("my-edit-id").value=btn.dataset.id;
            document.getElementById("my-edit-text").value=btn.dataset.content;
            document.getElementById("my-edit-movie-name").textContent="Фильм: "+btn.dataset.movie;
            document.getElementById("my-edit-msg").innerHTML="";
            document.getElementById("my-review-edit-modal").style.display="flex";
        }));
        container.querySelectorAll(".my-delete-btn").forEach(btn=>btn.addEventListener("click",async()=>{
            if(!confirm("Удалить рецензию?")) return;
            const res=await apiPost("/api/review/delete",{review_id:parseInt(btn.dataset.id)});
            if(res.ok) loadMyReviews();
        }));
    }
    loadMyReviews();
}

async function initAdmin() {
    const user=await fetchCurrentUser(); buildNav(user);
    if(!user||user.role!=="admin"){
        document.getElementById("admin-content").innerHTML='<div class="msg-error">Доступ запрещён.</div>';return;
    }

    buildGenreCheckboxes("f-genre-list",[]);

    const addMsg=document.getElementById("add-movie-msg");
    document.getElementById("add-movie-btn").addEventListener("click",async()=>{
        const title=document.getElementById("f-title").value.trim();
        if(!title){showMsg(addMsg,"Введите название.",true);return;}
        const genre=getCheckedGenres("f-genre-list");
        const res=await apiPost("/api/admin/add_movie",{
            title, release_year:document.getElementById("f-year").value,
            description:document.getElementById("f-desc").value.trim(),
            poster_url:document.getElementById("f-poster").value.trim(), genre
        });
        if(res.ok){
            showMsg(addMsg,"Фильм добавлен!",false);
            document.getElementById("f-title").value="";
            document.getElementById("f-year").value="";
            document.getElementById("f-desc").value="";
            document.getElementById("f-poster").value="";
            buildGenreCheckboxes("f-genre-list",[]);
            loadAdminMovies();
        } else showMsg(addMsg,res.error||"Ошибка.",true);
    });

    async function loadAdminMovies() {
        const tbody=document.getElementById("admin-movies-tbody");
        tbody.innerHTML="<tr><td colspan='4' class='loading'>Загрузка...</td></tr>";
        const movies=await fetch("/api/admin/movies").then(r=>r.json());
        if(!movies.length){tbody.innerHTML="<tr><td colspan='4' class='no-items'>Фильмов нет.</td></tr>";return;}
        tbody.innerHTML=movies.map(m=>`
            <tr>
                <td>${m.id}</td>
                <td><a href="/movie.html?id=${m.id}">${escHtml(m.title)}</a></td>
                <td>${m.release_year||"—"}</td>
                <td>
                    <button class="btn edit-movie-btn" data-id="${m.id}"
                        data-title="${escHtml(m.title)}" data-year="${m.release_year||''}"
                        data-desc="${escHtml(m.description||'')}" data-poster="${escHtml(m.poster_url||'')}"
                        data-genre="${escHtml(m.genre||'')}">✏️ Изменить</button>
                    &nbsp;
                    <button class="btn btn-danger delete-movie-btn" data-id="${m.id}" data-title="${escHtml(m.title)}">Удалить</button>
                </td>
            </tr>`).join("");

        tbody.querySelectorAll(".edit-movie-btn").forEach(btn=>btn.addEventListener("click",()=>{
            document.getElementById("edit-id").value=btn.dataset.id;
            document.getElementById("edit-title").value=btn.dataset.title;
            document.getElementById("edit-year").value=btn.dataset.year;
            document.getElementById("edit-desc").value=btn.dataset.desc;
            document.getElementById("edit-poster").value=btn.dataset.poster;
            const selGenres=btn.dataset.genre?btn.dataset.genre.split(",").map(g=>g.trim()).filter(Boolean):[];
            buildGenreCheckboxes("edit-genre-list",selGenres);
            document.getElementById("edit-msg").innerHTML="";
            document.getElementById("edit-modal").style.display="flex";
        }));
        tbody.querySelectorAll(".delete-movie-btn").forEach(btn=>btn.addEventListener("click",async()=>{
            if(!confirm(`Удалить фильм "${btn.dataset.title}"?`)) return;
            const res=await apiPost("/api/admin/delete_movie",{movie_id:parseInt(btn.dataset.id)});
            if(res.ok) loadAdminMovies();
        }));
    }
    loadAdminMovies();

    document.getElementById("edit-save-btn").addEventListener("click",async()=>{
        const id=document.getElementById("edit-id").value;
        const title=document.getElementById("edit-title").value.trim();
        const md=document.getElementById("edit-msg");
        if(!title){showMsg(md,"Введите название.",true);return;}
        const genre=getCheckedGenres("edit-genre-list");
        const res=await apiPost("/api/admin/update_movie",{
            movie_id:parseInt(id), title,
            release_year:document.getElementById("edit-year").value||null,
            description:document.getElementById("edit-desc").value.trim(),
            poster_url:document.getElementById("edit-poster").value.trim(), genre
        });
        if(res.ok){document.getElementById("edit-modal").style.display="none";loadAdminMovies();}
        else showMsg(md,res.error||"Ошибка.",true);
    });
    document.getElementById("edit-cancel-btn").addEventListener("click",()=>document.getElementById("edit-modal").style.display="none");
}

document.addEventListener("DOMContentLoaded",()=>{
    const page=document.body.dataset.page;
    if(page==="index") initIndex();
    else if(page==="films") initFilms();
    else if(page==="movie") initMovie();
    else if(page==="login") initLogin();
    else if(page==="register") initRegister();
    else if(page==="admin") initAdmin();
    else if(page==="profile") initProfile();
    else if(page==="user") initUser();
    else if(page==="my_reviews") initMyReviews();
});
