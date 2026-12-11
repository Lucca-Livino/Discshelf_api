import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db } from '../src/db/index'
import { users } from '../src/db/schema'
import { criarApp, limparBanco } from './helpers/app'

describe('POST /auth/login', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    await limparBanco()
    app = await criarApp()
  })

  afterEach(async () => {
    await app.close()
  })

  it('devolve token e usuário público', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana Souza', email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    const resposta = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    expect(resposta.statusCode).toBe(200)
    const corpo = resposta.json()
    expect(corpo.token).toEqual(expect.any(String))
    expect(corpo.user).toMatchObject({ name: 'Ana Souza', email: 'ana@gmail.com', role: 'USER' })
    expect(corpo.user).not.toHaveProperty('password')
    expect(corpo.user).not.toHaveProperty('googleId')
  })

  it('recusa senha em conta criada só pelo Google', async () => {
    await db.insert(users).values({ name: 'Ana', email: 'ana@gmail.com', password: null, googleId: 'g-1' })

    const resposta = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'qualquer-coisa' },
    })

    expect(resposta.statusCode).toBe(401)
    expect(resposta.json().message).toBe('Credenciais inválidas')
  })

  it('recusa senha errada em conta normal', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana Souza', email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    const resposta = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'senha-errada-1' },
    })

    expect(resposta.statusCode).toBe(401)
    expect(resposta.json().message).toBe('Credenciais inválidas')
  })

  it('ignora maiúsculas e minúsculas no email', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana Souza', email: 'Ana@Gmail.com', password: 'senha-forte-1' },
    })

    const resposta = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    expect(resposta.statusCode).toBe(200)
  })
})
