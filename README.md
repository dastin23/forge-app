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

Salin `apps/api/.env.example` menjadi `apps/api/.env` lalu sesuaikan nilainya.

## Infrastruktur lokal (opsional)

```sh
docker compose up -d   # PostgreSQL + Redis
```
