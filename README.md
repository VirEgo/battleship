# Морской бой

Классическая игра "Морской бой" с 3D-графикой и мультиплеером на двух игроков.

## Возможности

- **Один игрок** — игра против ИИ с тремя уровнями сложности
- **Два игрока** — онлайн мультиплеер через WebSocket
- **3D-режим** — Three.js с эффектами воды и взрывов
- **Мобильная адаптация** — полная поддержка телефонов и планшетов

## Запуск локально

### Фронтенд
```bash
npm install
npm start
```
Откройте http://localhost:4200

### Сервер мультиплеера (отдельный терминал)
```bash
cd server
npm install
npm start
```
Сервер запустится на ws://localhost:3000

## Деплой

### GitHub Pages (фронтенд)
1. Создайте репозиторий на GitHub
2. Загрузите код
3. В настройках репозитория: Settings → Pages → Source: GitHub Actions
4. При пуше в `main` ветку автоматически развернётся

### Сервер мультиплеера (Render.com)
1. Зарегистрируйтесь на https://render.com
2. Создайте новый Web Service
3. Подключите репозиторий с сервером
4. Настройки:
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `node index.js`
5. После деплоа обновите URL в `src/environments/environment.prod.ts`

## Структура проекта

```
battleship/
├── src/app/
│   ├── models/          # Данные и интерфейсы
│   ├── services/        # GameService, MultiplayerService
│   └── components/      # UI компоненты
├── server/              # WebSocket сервер
│   ├── index.js         # Серверная логика
│   ├── package.json     # Зависимости сервера
│   └── Dockerfile       # Для деплоа
└── .github/workflows/   # GitHub Actions
```

## Технологии

- Angular 21 (Standalone components, Signals)
- Three.js (3D-рендеринг)
- Node.js + WebSocket (мультиплеер)
- SCSS
