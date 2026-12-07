import os #папки, пути
import shutil#файлы
import sqlite3
from dotenv import load_dotenv#настройки API из env
from fastapi import FastAPI, HTTPException, Depends, File, UploadFile, Form#связка с html на вход
from fastapi.middleware.cors import CORSMiddleware#разрешшение отправки запросов на сервер
from fastapi.staticfiles import StaticFiles#связка с html на выход (папки)
from fastapi.responses import FileResponse#использование конкретного файла
from pydantic import BaseModel#схемы данных FASTAPI и JSON
from passlib.context import CryptContext#хешироваение паролей
import uuid# создание id


# Загрузка переменных из .env
load_dotenv()

DATABASE_PATH = os.getenv("DATABASE_PATH", "app.db")
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "uploads")

# 1. Настройка папки для хранения картинок
os.makedirs(UPLOAD_DIR, exist_ok=True)

class UserAuth(BaseModel):
    username: str
    password: str

class CommentCreate(BaseModel):
    article_id: str
    author: str
    content: str

# 2. Инициализация приложения
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Раздача загруженных картинок по адресу /uploads
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# 3. База данных
def get_db():
    conn = sqlite3.connect(DATABASE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()

@app.on_event("startup")
def startup():
    db = sqlite3.connect(DATABASE_PATH, check_same_thread=False)
    db.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL
        )
    """)
    db.execute("""
        CREATE TABLE IF NOT EXISTS comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            article_id TEXT NOT NULL,
            author TEXT NOT NULL,
            content TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)
    db.execute("""
        CREATE TABLE IF NOT EXISTS articles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            author TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)

    try:
        db.execute("ALTER TABLE articles ADD COLUMN image_url TEXT")
    except sqlite3.OperationalError:
        pass

    db.commit()
    db.close()

# 4. Эндпоинты аутентификации
@app.post("/register")
def register(user: UserAuth, db: sqlite3.Connection = Depends(get_db)):
    try:
        hashed_password = pwd_context.hash(user.password)
        db.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            (user.username, hashed_password)
        )
        db.commit()
        return {"message": "Пользователь успешно зарегистрирован"}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Пользователь уже существует")

@app.post("/login")
def login(user: UserAuth, db: sqlite3.Connection = Depends(get_db)):
    db_user = db.execute("SELECT * FROM users WHERE username = ?", (user.username,)).fetchone()
    if not db_user or not pwd_context.verify(user.password, db_user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    return {"message": "Авторизация успешна"}

# 5. Эндпоинты статей
@app.post("/articles")
def create_article(
    title: str = Form(...),
    content: str = Form(...),
    author: str = Form(...),
    image: UploadFile = File(None),
    db: sqlite3.Connection = Depends(get_db)
):
    #  Автоматическая генерация уникального идентификатора 
    slug = str(uuid.uuid4())

    image_url = None
    if image and image.filename:
        # с помощью uuid уникальныое имя файла картинки, 
        file_ext = os.path.splitext(image.filename)[1]
        unique_filename = f"{uuid.uuid4()}{file_ext}"
        file_location = os.path.join(UPLOAD_DIR, unique_filename)
        
        with open(file_location, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        image_url = f"/uploads/{unique_filename}"

    try:
        db.execute(
            "INSERT INTO articles (slug, title, content, author, image_url) VALUES (?, ?, ?, ?, ?)",
            (slug, title, content, author, image_url)
        )
        db.commit()
        # Возвращаем сгенерированный slug фронтенду
        return {"message": "Статья опубликована", "slug": slug}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=500, detail="Ошибка уникальности идентификатора")


@app.get("/articles")
def get_articles(db: sqlite3.Connection = Depends(get_db)):
    articles = db.execute(
        "SELECT slug, title, author, image_url, timestamp FROM articles ORDER BY timestamp DESC"
    ).fetchall()
    return [dict(a) for a in articles]

@app.get("/articles/{slug}")
def get_article(slug: str, db: sqlite3.Connection = Depends(get_db)):
    article = db.execute(
        "SELECT slug, title, content, author, image_url, timestamp FROM articles WHERE slug = ?", (slug,)
    ).fetchone()
    if not article:
        raise HTTPException(status_code=404, detail="Статья не найдена")
    return dict(article)

@app.delete("/articles/{slug}")
def delete_article(slug: str, author: str, db: sqlite3.Connection = Depends(get_db)):
    cursor = db.cursor()
    article = cursor.execute("SELECT author, image_url FROM articles WHERE slug = ?", (slug,)).fetchone()

    if not article:
        raise HTTPException(status_code=404, detail="Статья не найдена")

    if article["author"] != author:
        raise HTTPException(status_code=403, detail="Нет прав на удаление этой статьи")

    if article["image_url"]:
        filename = os.path.basename(article["image_url"])
        file_path = os.path.join(UPLOAD_DIR, filename)
        if os.path.exists(file_path):
            os.remove(file_path)

    cursor.execute("DELETE FROM articles WHERE slug = ?", (slug,))
    cursor.execute("DELETE FROM comments WHERE article_id = ?", (slug,))
    db.commit()
    return {"message": "Статья и её комментарии удалены"}

# 6. Эндпоинты комментариев
@app.post("/comments")
def add_comment(comment: CommentCreate, db: sqlite3.Connection = Depends(get_db)):
    db.execute(
        "INSERT INTO comments (article_id, author, content) VALUES (?, ?, ?)",
        (comment.article_id, comment.author, comment.content)
    )
    db.commit()
    return {"message": "Комментарий добавлен"}

@app.get("/comments/{article_id}")
def get_comments(article_id: str, db: sqlite3.Connection = Depends(get_db)):
    comments = db.execute(
        "SELECT id, author, content, timestamp FROM comments WHERE article_id = ? ORDER BY timestamp DESC",
        (article_id,)
    ).fetchall()
    return [{"id": c["id"], "author": c["author"], "content": c["content"], "timestamp": c["timestamp"]} for c in comments]

@app.delete("/comments/{comment_id}")
def delete_comment(comment_id: int, author: str, db: sqlite3.Connection = Depends(get_db)):
    cursor = db.cursor()
    comment = cursor.execute("SELECT author FROM comments WHERE id = ?", (comment_id,)).fetchone()
    if not comment:
        raise HTTPException(status_code=404, detail="Комментарий не найден")
    if comment["author"] != author:
        raise HTTPException(status_code=403, detail="Нет прав")
    cursor.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
    db.commit()
    return {"message": "Удалено"}

# 7. Раздача фронтенда (строго в конце файла)
ALLOWED_STATIC_FILES = {
    "index.html",
    "auth.html",
    "article.html",
    "create.html",
    "style.css",
    "script.js",
    "fon.jpg",
}

@app.get("/")
def serve_index():
    return FileResponse("index.html")

@app.get("/{filename}")
def serve_static(filename: str):
    if filename in ALLOWED_STATIC_FILES and os.path.exists(filename):
        return FileResponse(filename)
    raise HTTPException(status_code=404, detail="Файл не найден")