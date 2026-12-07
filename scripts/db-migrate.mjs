#!/usr/bin/env node
// Aplica database/migrations/003_postgres_schema.sql no banco de DATABASE_URL.
// Uso: node --env-file=.env.local scripts/db-migrate.mjs
import { readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!url) { console.error('DATABASE_URL não definida'); process.exit(1) }

const sql = neon(url)
const file = new URL('../database/migrations/003_postgres_schema.sql', import.meta.url)
const statements = readFileSync(file, 'utf8')
  .replace(/--.*$/gm, '')
  .split(';')
  .map(s => s.trim())
  .filter(Boolean)

for (const stmt of statements) await sql.query(stmt)
const tables = await sql.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 's4_%' ORDER BY 1")
console.log(`✓ ${statements.length} comandos aplicados. Tabelas: ${tables.map(t => t.table_name).join(', ')}`)
