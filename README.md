# Liquid Glass Bank

Демо банковское SPA-приложение с liquid glass дизайном. Данные хранятся в `localStorage` браузера.

## Запуск локально

```bash
npm start
# или: npx serve .
```

## Деплой на GitHub Pages

1. Создай репозиторий на GitHub (например `liquid-glass-bank`).
2. Залей код в ветку `main`:

```bash
git init
git add .
git commit -m "Initial commit: Liquid Glass Bank"
git branch -M main
git remote add origin https://github.com/ТВОЙ_ЮЗЕР/liquid-glass-bank.git
git push -u origin main
```

3. В репозитории: **Settings → Pages → Build and deployment → Source** → выбери **GitHub Actions**.
4. После push workflow `.github/workflows/pages.yml` сам соберёт и опубликует сайт.
5. Сайт будет доступен по адресу:

```
https://ТВОЙ_ЮЗЕР.github.io/liquid-glass-bank/
```

> Пути в проекте относительные — всё работает из подпапки репозитория без дополнительной настройки. Файл `.nojekyll` отключает Jekyll, чтобы ES-модули в `js/` корректно отдавались.

### Если Pages не запускается

- Убедись, что в **Settings → Pages → Source** выбран **GitHub Actions**, а не «Deploy from a branch».
- Проверь вкладку **Actions** — workflow должен завершиться зелёным.
- Первый деплой может занять 1–2 минуты.

## Учётные записи

| Роль | Логин | Пароль |
|------|-------|--------|
| Админ | admin | admin123 |
| Банкир | banker | banker123 |

## Возможности

- Выпуск карт с **выбором тарифа** (Стандарт / Золотой / Платиновый / VIP)
- **Смена тарифа** на существующей карте
- **Кэшбэк** на входящие переводы и пополнения (по тарифу карты)
- Переводы между картами
- Профиль, смена пароля, экспорт истории в CSV
- Панель администратора и банкира
- Хеширование паролей (SHA-256 + salt), сессия 30 мин, защита от брутфорса

## Структура

```
liquid-glass-bank/
├── index.html
├── css/styles.css
└── js/
    ├── app.js      — логика приложения
    ├── auth.js     — аутентификация и сессии
    ├── storage.js  — данные и транзакции
    ├── ui.js       — рендеринг интерфейса
    └── utils.js    — утилиты
```

## Примечание по безопасности

Это **клиентское демо**. Пароли и данные видны через DevTools. Для реального банка нужен backend с bcrypt/Argon2, HTTPS, JWT и серверной валидацией.
