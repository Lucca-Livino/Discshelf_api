import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { db } from '../src/db/index'
import { users } from '../src/db/schema'
import { criarApp, limparBanco } from './helpers/app'

const SENHA = 'senha-forte-1'

describe('PATCH /users/me', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    await limparBanco()
    app = await criarApp()
  })

  afterEach(async () => {
    await app.close()
  })

  async function cadastrarELogar() {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana Souza', email: 'ana@gmail.com', password: SENHA },
    })
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: SENHA },
    })
    return login.json<{ token: string }>().token
  }

  function tokenDeContaGoogle(id: string) {
    return app.jwt.sign({ sub: id, role: 'USER' })
  }

  function patch(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: 'PATCH',
      url: '/users/me',
      headers: { authorization: `Bearer ${token}` },
      payload,
    })
  }

  it('recusa sem token', async () => {
    const resposta = await app.inject({ method: 'PATCH', url: '/users/me', payload: { name: 'Bia' } })
    expect(resposta.statusCode).toBe(401)
  })

  it('troca o nome sem pedir a senha atual', async () => {
    const token = await cadastrarELogar()

    const resposta = await patch(token, { name: 'Ana Lima' })

    expect(resposta.statusCode).toBe(200)
    expect(resposta.json()).toMatchObject({ name: 'Ana Lima', temSenha: true })
  })

  it('exige a senha atual para trocar a senha', async () => {
    const token = await cadastrarELogar()

    const resposta = await patch(token, { password: 'senha-nova-123' })

    expect(resposta.statusCode).toBe(400)
    expect(resposta.json().message).toBe('Informe a senha atual')
  })

  it('recusa senha atual errada ao trocar o email', async () => {
    const token = await cadastrarELogar()

    const resposta = await patch(token, { email: 'outra@gmail.com', currentPassword: 'errada-123' })

    expect(resposta.statusCode).toBe(403)
    expect(resposta.json().message).toBe('Senha atual incorreta')
    const [salvo] = await db.select().from(users)
    expect(salvo!.email).toBe('ana@gmail.com')
  })

  it('troca a senha com a senha atual correta', async () => {
    const token = await cadastrarELogar()

    const resposta = await patch(token, { password: 'senha-nova-123', currentPassword: SENHA })
    expect(resposta.statusCode).toBe(200)
    expect(resposta.json()).not.toHaveProperty('password')

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'senha-nova-123' },
    })
    expect(login.statusCode).toBe(200)
  })

  it('conta só Google não troca email nem cria senha', async () => {
    const [conta] = await db
      .insert(users)
      .values({ name: 'Ana', email: 'ana@gmail.com', password: null, googleId: 'g-1' })
      .returning()
    const token = tokenDeContaGoogle(conta!.id)

    const senha = await patch(token, { password: 'senha-nova-123' })
    const email = await patch(token, { email: 'outra@gmail.com', currentPassword: 'qualquer' })

    expect(senha.statusCode).toBe(403)
    expect(email.statusCode).toBe(403)
    const [salvo] = await db.select().from(users).where(eq(users.id, conta!.id))
    expect(salvo).toMatchObject({ email: 'ana@gmail.com', password: null })
  })

  it('conta só Google ainda troca o nome e vem com temSenha false', async () => {
    const [conta] = await db
      .insert(users)
      .values({ name: 'Ana', email: 'ana@gmail.com', password: null, googleId: 'g-1' })
      .returning()

    const resposta = await patch(tokenDeContaGoogle(conta!.id), { name: 'Ana Lima' })

    expect(resposta.statusCode).toBe(200)
    expect(resposta.json()).toMatchObject({ name: 'Ana Lima', temSenha: false })
    expect(resposta.json()).not.toHaveProperty('googleId')
  })
})
