import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { NOME_BANCO_TESTE, URL_BANCO_ADMIN, URL_BANCO_TESTE } from './config-teste'

async function garantirBancoDeTeste() {
  const admin = postgres(URL_BANCO_ADMIN, { max: 1, onnotice: () => {} })
  try {
    const existe = await admin`SELECT 1 FROM pg_database WHERE datname = ${NOME_BANCO_TESTE}`
    if (existe.length === 0) {
      // identificador não aceita parâmetro; a constante é interna, sem entrada externa
      await admin.unsafe(`CREATE DATABASE "${NOME_BANCO_TESTE}"`)
    }
  } finally {
    await admin.end()
  }
}

export async function setup() {
  try {
    await garantirBancoDeTeste()
  } catch (erro) {
    throw new Error(
      'Postgres de teste indisponível em localhost:5434. Rode `docker compose up -d` no Discshelf_api.',
      { cause: erro },
    )
  }

  const cliente = postgres(URL_BANCO_TESTE, { max: 1, onnotice: () => {} })
  try {
    await migrate(drizzle(cliente), { migrationsFolder: 'src/db/migrations' })
  } finally {
    await cliente.end()
  }
}
