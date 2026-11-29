# FORGE

FORGE — Built Through Progress. Gym Management & Fitness Performance Platform.

Monorepo berisi frontend Vue.js dan backend Express.js.

## Struktur

```
forge-app/
├── apps/
│   ├── web/        # Frontend Vue 3 + Vite (@forge/web)
│   └── api/        # Backend Express.js (@forge/api)
├── packages/
│   └── shared/     # Tipe & konstanta bersama (@forge/shared)
├── docker-compose.yml
└── package.json    # root workspace (npm workspaces)
```

## Prasyarat

- Node.js `^22.18.0 || >=24.12.0`
- npm (workspaces)

## Setup

```sh
npm install
```

## Menjalankan

```sh
# Frontend (http://localhost:5173)
npm run dev:web

# Backend (http://localhost:3000, health: /api/health)
npm run dev:api
```

## Type-check & build

```sh
npm run type-check
npm run build
```

## Environment

```sh
# Backend
cp apps/api/.env.example apps/api/.env

# Frontend
cp apps/web/.env.example apps/web/.env
```

Frontend memakai Vite proxy: request ke `/api` diteruskan ke `http://localhost:3000` saat development.

## Stack

- Frontend: Vue 3, Vue Router, Pinia, Axios, Tailwind CSS v4, Vite
- Backend: Express.js, TypeScript (tsx)
- Shared: `@forge/shared`

## Infrastruktur lokal (opsional)

```sh
docker compose up -d   # PostgreSQL + Redis
```
