# E-Visa

E-Visa — полнофункциональная веб-платформа для онлайн-подачи визовых заявок в Кыргызстан (Джалал-Абадская область, г. Манас).

Платформа включает:
- публичный сайт с информацией по визам;
- личный кабинет клиента (регистрация, подача заявки, загрузка документов, отслеживание статуса);
- админ-панель для модерации заявок и загрузки готовой визы.

## Технологии

- **Frontend:** HTML5, CSS3, JavaScript (без фреймворков)
- **Backend:** Node.js + Express
- **База данных и Auth:** Supabase (PostgreSQL + Storage + Auth)
- **Уведомления:** Telegram Bot API

## Структура проекта

- `frontend/public/` — публичные страницы и клиентский кабинет
- `backend/src/` — REST API, middleware, контроллеры, сервисы
- `admin/` — интерфейс админ-панели
- `supabase/migrations/` — SQL-миграции и сиды

## Требования

- Node.js 18+
- npm
- Supabase project

## Быстрый старт (локально)

1. **Клонируйте/откройте проект** в рабочей папке.
2. **Установите зависимости backend:**
   ```bash
   cd backend
   npm install
   ```
3. **Создайте `.env`:**
   - скопируйте `backend/.env.example` в `backend/.env`
   - заполните значения переменных (см. ниже)
4. **Подготовьте Supabase:**
   - создайте проект в Supabase
   - выполните SQL из `supabase/migrations/001_initial_schema.sql` в SQL Editor
5. **Запустите API:**
   ```bash
   npm start
   ```
6. **Запустите frontend** (например через Live Server) из `frontend/public`.
7. **Откройте сайт** и проверьте работу:
   - публичные страницы
   - `/login.html`, `/register.html`
   - `/dashboard/index.html`

## Переменные окружения (`backend/.env`)

### Supabase
- `SUPABASE_URL` — URL проекта Supabase
- `SUPABASE_ANON_KEY` — публичный anon key (для проверки JWT)
- `SUPABASE_SERVICE_ROLE_KEY` — сервисный ключ (только backend)

### Telegram
- `TELEGRAM_BOT_TOKEN` — токен Telegram-бота
- `TELEGRAM_ADMIN_CHAT_ID` — chat ID администраторов

### App
- `PORT` — порт API (по умолчанию `3000`)
- `NODE_ENV` — режим окружения (`development`/`production`)
- `FRONTEND_URL` — разрешённый origin фронтенда для CORS
- `ADMIN_URL` — URL админ-панели (используется в ссылках и уведомлениях)

### JWT (опционально)
- `JWT_SECRET` — дополнительный секрет, если используется отдельная JWT-логика

## Настройка Supabase (пошагово)

1. Создайте новый проект в Supabase.
2. Откройте **SQL Editor**.
3. Выполните файл `supabase/migrations/001_initial_schema.sql`.
4. Убедитесь, что созданы таблицы:
   - `profiles`
   - `visa_categories`
   - `applications`
   - `documents`
   - `status_history`
   - `notifications`
5. Убедитесь, что:
   - включены RLS-политики,
   - созданы триггеры (`on_status_change`, `on_auth_user_created`),
   - добавлены базовые категории виз (seed в том же SQL-файле).
6. В Storage создайте бакеты:
   - `documents`
   - `visas`

## Полезные проверки

- Health API: `GET http://localhost:3000/health`
- Проверка Supabase-подключения: `GET http://localhost:3000/api/health/supabase`

## Примечание по безопасности

- Никогда не публикуйте `SUPABASE_SERVICE_ROLE_KEY` на клиенте.
- Для production ограничьте CORS точными доменами.
- Регулярно проверяйте политики RLS и доступ к Storage.
