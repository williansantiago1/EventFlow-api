# EventFlow API

Fastify + Prisma + worker BullMQ.

## Estrutura

```text
api/
  prisma/          # schema, migrations, seed
  src/
    controller/
    repository/
    services/
    routes/
    entities/
    platform/
    worker/
    lib/           # erros, ids, money…
    config/        # env
    db/            # Prisma client
    queue/         # BullMQ / Redis
```

## Setup

```bash
cp .env.example .env
npm install
npm run infra:up
npm run db:push
npm run db:seed
```

## Dev

```bash
npm run dev         # HTTP :3001
npm run dev:worker  # filas
```

## Demo

Senha: `EventFlowDemo123!`

| Papel       | E-mail                      |
| ----------- | --------------------------- |
| Comprador   | `buyer@eventflow.local`     |
| Organizador | `organizer@eventflow.local` |
| Staff       | `staff@eventflow.local`     |
# EventFlow-api
