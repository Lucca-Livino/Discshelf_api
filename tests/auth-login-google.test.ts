import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../src/db/index'
import { users } from '../src/db/schema'
import { AuthService } from '../src/services/AuthService'
import { assinarTokenGoogle } from './helpers/google'
import { criarApp, limparBanco } from './helpers/app'

describe('AuthService.loginGoogle', () => {
  let app: FastifyInstance
  let service: AuthService

  beforeEach(async () => {
    await limparBanco()
    app = await criarApp()
    service = new AuthService(app)
  })

  afterEach(async () => {
    await app.close()
  })

  it('ao vincular a uma conta existente, zera a senha', async () => {
    await service.register({ name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' })

    const sessao = await service.loginGoogle(await assinarTokenGoogle({ sub: 'g-1' }))

    expect(sessao.user.email).toBe('ana@gmail.com')
    const [linha] = await db.select().from(users).where(eq(users.email, 'ana@gmail.com'))
    expect(linha?.password).toBeNull()
    expect(linha?.googleId).toBe('g-1')
  })

  it('recusa vincular conta já ligada a outro Google com 409', async () => {
    await db.insert(users).values({ name: 'Ana', email: 'ana@gmail.com', password: null, googleId: 'g-1' })

    await expect(
      service.loginGoogle(await assinarTokenGoogle({ sub: 'g-2' })),
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('cria conta nova sem senha', async () => {
    const sessao = await service.loginGoogle(await assinarTokenGoogle({ sub: 'g-3', email: 'Novo@Gmail.com' }))
    expect(sessao.user.email).toBe('novo@gmail.com')
  })

  it('logins simultâneos do mesmo Google não geram erro', async () => {
    const token = await assinarTokenGoogle({ sub: 'g-4', email: 'par@gmail.com' })
    const resultados = await Promise.all([service.loginGoogle(token), service.loginGoogle(token)])
    expect(resultados[0].user.id).toBe(resultados[1].user.id)
  })
})
