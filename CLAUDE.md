# S4 Assessoria — CLAUDE.md

Guia técnico para o assistente de IA neste projeto. Leia antes de qualquer tarefa.

---

## Visão Geral

**S4 Assessoria** é uma plataforma B2B SaaS de gestão de projetos para consultores.
Produção: https://s4assessoria.com.br

Stack: React 19 · TypeScript · Vite 8 · Tailwind 4 · Vercel · Postgres (Neon) · Resend · Sentry

---

## Regra Crítica: Vercel Hobby — Limite de 12 Funções Serverless

**NUNCA** adicione uma nova função serverless (`api/*.js` ou `api/**/*.js`) sem remover outra primeiro.

Contagem atual (12/12):
```
api/auth/forgot-password.js  ← 1
api/auth/login.js            ← 2
api/auth/logout.js           ← 3
api/auth/me.js               ← 4
api/auth/register.js         ← 5
api/auth/reset-password.js   ← 6
api/notifications/deadline.js ← 7
api/services/clients.js      ← 8
api/services/parameters.js   ← 9
api/services/projects.js     ← 10
api/services/steps.js        ← 11
api/services/users.js        ← 12
```

`api/health.js` é Edge Function e NÃO conta para o limite.

---

## Banco de Dados — Postgres (Neon)

Banco: Neon Postgres, região `iad1` (mesma das funções Vercel), provisionado pela
integração Vercel Marketplace (`vercel integration add neon`). Substituiu o Oracle ADB
Always Free, **apagado pela Oracle por inatividade em 2026-12** (sem backup — dados perdidos).

- Schema: `database/migrations/003_postgres_schema.sql` (001/002 são históricas, Oracle)
- Aplicar: `node --env-file=.env.local scripts/db-migrate.mjs` (após `vercel env pull`)
- Acesso: `api/_lib/db.js` (driver HTTP `@neondatabase/serverless`, SQL sempre parametrizado)

## Arquitetura de API

```
Frontend (React) → /api/projects/ → api/services/projects.js (Node.js serverless)
                                  → api/_lib/resource.js (CRUD genérico + sessão)
                                  → api/_lib/db.js → Postgres (Neon)
```

- O contrato HTTP é o mesmo da época do ORDS (`?q={...}&orderby=&limit=` → `{ items }`),
  para o frontend (`src/lib/api.ts`) não mudar.
- **Dono dos dados vem sempre da sessão** (`api/_lib/session.js`). `user_id` enviado pelo
  navegador é ignorado. Painel admin (`/api/users`) checa o email admin no servidor.
- Chamadas de serviço (health check) usam o header `x-s4-internal-key` = `INTERNAL_API_KEY`.

## Variáveis de Ambiente (Vercel)

| Var | Uso |
|-----|-----|
| `DATABASE_URL` | Conexão Postgres Neon (criada pela integração Vercel) |
| `INTERNAL_API_KEY` | Valida requests internos (servidor) |
| `VITE_INTERNAL_API_KEY` | Chave interna no bundle do frontend |
| `AUTH_PEPPER` | Pepper para Argon2 (hashing de senhas) |
| `RESET_SECRET` | Segredo para tokens de reset de senha |
| `RESEND_API_KEY` | API Key do Resend (emails) |
| `SESSION_SECRET` | Segredo para assinatura HMAC de sessões |

---

## Landing page (repositório separado)

A landing pública (`/`) vive em **MuriloTBS/s4-landing** (projeto Vercel `s4-landing`,
ligado ao Git — merge em `main` publica). Este projeto só repassa `/`, `/landing` e
`/lp/*` para `https://s4-landing.vercel.app` via `vercel.json`. Colaboradores externos da
landing têm acesso apenas àquele repositório.

## Tabelas

| Tabela | Endpoint API |
|--------|-------------|
| `s4_projects` | `/api/projects/` |
| `s4_clients` | `/api/clients/` |
| `s4_users` | `/api/users/` (admin) |
| `s4_parameters` | `/api/parameters/` |
| `s4_project_steps` | `/api/steps/` |
| `s4_organizations` | — (criada no cadastro) |

---

## Observabilidade

**Real-time:** `src/components/admin/SystemStatus.tsx` — card no AdminPanel que pinga
`/api/projects/?limit=1` a cada 5 minutos e mostra latência e status.

**Cron:** `api/notifications/deadline.js` executa health check do banco a cada execução
(9h diárias via `vercel.json`). Loga `[S4-HEALTH]` no console Vercel se o banco cair.

---

## LGPD

- Página pública: `/privacidade` → `src/pages/PrivacyPolicy.tsx`
- Consentimento no cadastro: checkbox obrigatório em `src/pages/Login.tsx`
- Operadores subcontratados declarados: Neon (EUA), Vercel, Resend, Sentry

---

## Comandos Comuns

```bash
npm run dev          # Vite apenas (sem API functions)
vercel dev           # Vite + serverless functions locais (porta 3001 se 3000 ocupada)
vercel --prod        # Deploy de produção (o projeto Vercel NÃO está ligado ao Git)
npm run build        # Build de produção (TypeScript + Vite)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm test             # Vitest
npm run test:e2e     # Playwright BDD
```

---

## Convenções de Commit

Formato: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`, `perf:`

Commits recentes relevantes:
- `7bbb677` feat: migra banco do Oracle ORDS para Postgres (Neon)
- `8ef7985` feat: OAuth2 no ORDS e observabilidade em produção
- `f125c65` feat: LGPD — política de privacidade, consentimento e rodapé legal
- `0e2e396` fix: restaura api/services Node.js (contorna bloqueio ORDS no Cloudflare)

---

## Filosofia do Projeto

CLI First → Observabilidade → UI

- Novas features devem funcionar 100% via CLI antes de ter UI
- UI nunca deve ser obrigatória para operação do sistema
