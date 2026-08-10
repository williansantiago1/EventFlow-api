# EventFlow API

Fastify + Prisma + worker BullMQ.

### Front
Clone o repositório do front para ter as duas aplicações funcionando: https://github.com/williansantiago1/EventFlow-front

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
    worker/        # processo de filas (BullMQ)
    lib/
    config/
    db/
    queue/
```

## Setup

```bash
cp .env.example .env
npm install
npm run infra:up    # Postgres :5437, Redis :6382, MinIO :9002
npm run db:push
npm run db:seed
```

## Como rodar

Use **dois terminais** na pasta `api/` (a API HTTP e o worker são processos separados).

**Terminal 1 — API (HTTP)**

```bash
npm run dev
```

Sobe o servidor em http://localhost:3001.

**Terminal 2 — Worker (filas)**

```bash
npm run dev:worker
```

Processa reservas, pagamento fake, emissão de ingresso e outbox. Sem o worker, o checkout não completa o fluxo de filas.

Opcional — subir o front em outro terminal:

```bash
cd ../web
npm install
npm run dev
```

Abre em http://localhost:5174.

## Comandos úteis

| Comando | O que faz |
| ------- | --------- |
| `npm run infra:up` | Docker: Postgres, Redis, MinIO |
| `npm run infra:down` | Para a infra |
| `npm run db:push` | Aplica o schema Prisma |
| `npm run db:seed` | Dados demo |
| `npm run dev` | API em modo watch |
| `npm run dev:worker` | Worker em modo watch |
| `npm run build` | Compila TypeScript |
| `npm start` | API compilada (`dist/`) |
| `npm run start:worker` | Worker compilado |

## Demo

Senha: `EventFlowDemo123!`

| Papel       | E-mail                      |
| ----------- | --------------------------- |
| Comprador   | `buyer@eventflow.local`     |
| Organizador | `organizer@eventflow.local` |
| Staff       | `staff@eventflow.local`     |

Evento seed: `noite-demo-eventflow`.
