# Trove

A personal place to save links and favorite videos, so I don't keep dozens of
browser tabs open (they eat RAM). Paste a URL and Trove saves it with a preview:
an embedded player for YouTube, an image + title + description card for other
sites.

The step-by-step roadmap is in [PLAN.md](./PLAN.md).

## Stack

- [TanStack Start](https://tanstack.com/start) (React, TanStack Router, server functions)
- PostgreSQL 16 (Docker Compose) + [Drizzle ORM](https://orm.drizzle.team)
- Tailwind CSS v4 + shadcn/ui
- `cheerio` for reading page metadata
- Biome for lint/format, pnpm as package manager

## Getting started

```bash
pnpm install
cp .env.example .env        # then set your Postgres password in DATABASE_URL
docker compose up -d        # starts Postgres (container: trove-db)
pnpm drizzle-kit push       # creates the tables from src/db/schema.ts
pnpm dev                    # http://localhost:3000
```

## Scripts

| Command | What it does |
| ------- | ------------ |
| `pnpm dev` | Dev server on port 3000 |
| `pnpm build` / `pnpm start` | Production build / run it |
| `pnpm check` | Biome lint + format check |
| `pnpm drizzle-kit push` | Sync the DB with `src/db/schema.ts` |

## Project layout

```
src/
  routes/     file-based routes (routeTree.gen.ts is generated, don't edit)
  server/     server functions (code that runs only on the server)
  db/         Drizzle schema and db client
  components/ui/  shadcn components
```

Add shadcn components with `pnpm dlx shadcn@latest add <name>`.
