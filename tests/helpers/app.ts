import { sql } from 'drizzle-orm'
import { buildApp } from '../../src/app'
import { db } from '../../src/db/index'

export async function criarApp() {
  const app = await buildApp()
  await app.ready()
  return app
}

export async function limparBanco() {
  await db.execute(sql`TRUNCATE TABLE users RESTART IDENTITY CASCADE`)
}
