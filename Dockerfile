FROM python:3.11-slim

WORKDIR /app

# Копируем весь проект
COPY . .

# Создаём папку для аватарок (на случай если её нет)
RUN mkdir -p static/avatars

EXPOSE 8000

CMD ["python", "server.py"]
