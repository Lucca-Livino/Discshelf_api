// Runner do repair-position-backfill.sql via cliente postgres-js (dispensa psql).
//
// Uso:
//   npm run db:repair-positions
// ou:
//   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/repair-position-backfill.ts
//
// Requer DATABASE_URL no ambiente (.env) e o banco acessível.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postgres from 'postgres'

const __dirname = dirname(fileURLToPath(import.meta.url))
const sql = readFileSync(join(__dirname, 'repair-position-backfill.sql'), 'utf8')

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL não definido. Rode com --env-file=.env.')
  process.exit(1)
}

// max: 1 permite rodar BEGIN/COMMIT do .sql via unsafe (multi-statement)
const client = postgres(url, { max: 1 })

try {
  await client.unsafe(sql)
  console.log('Backfill de position corrigido (added_at DESC).')
} catch (err) {
  console.error('Falha ao corrigir backfill:', err)
  process.exitCode = 1
} finally {
  await client.end()
}
