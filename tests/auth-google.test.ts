import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { env } from '../src/config/env'
import { db } from '../src/db/index'
import { users } from '../src/db/schema'
import { criarApp, limparBanco } from './helpers/app'
import { assinarTokenGoogle, type ClaimsGoogle } from './helpers/google'

async function buscarUsuario(email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email))
  return user
}

describe('POST /auth/google', () => {
  let app: FastifyInstance

  async function entrarComGoogle(claims: ClaimsGoogle = {}) {
    const credential = await assinarTokenGoogle(claims)
    return app.inject({ method: 'POST', url: '/auth/google', payload: { credential } })
  }

  beforeEach(async () => {
    await limparBanco()
    app = await criarApp()
  })

  afterEach(async () => {
    await app.close()
    env.MAX_USERS = 0
  })

  it('cria conta nova sem senha e devolve sessão', async () => {
    const resposta = await entrarComGoogle({ sub: 'g-1', email: 'ana@gmail.com', name: 'Ana Souza' })

    expect(resposta.statusCode).toBe(200)
    const { token, user } = resposta.json()
    expect(user).toMatchObject({ name: 'Ana Souza', email: 'ana@gmail.com', role: 'USER' })
    expect(user).not.toHaveProperty('password')
    expect(user).not.toHaveProperty('googleId')
    expect(app.jwt.verify<{ sub: string }>(token).sub).toBe(user.id)

    const salvo = await buscarUsuario('ana@gmail.com')
    expect(salvo).toMatchObject({ googleId: 'g-1', password: null })
  })

  it('grava o email em minúsculas quando o token traz maiúsculas', async () => {
    const resposta = await entrarComGoogle({ sub: 'g-1', email: 'Ana@Gmail.com' })

    expect(resposta.statusCode).toBe(200)
    expect(resposta.json().user.email).toBe('ana@gmail.com')
    expect(await buscarUsuario('ana@gmail.com')).toBeDefined()
  })

  it('reconhece o mesmo usuário pelo google_id no login seguinte', async () => {
    const primeira = await entrarComGoogle({ sub: 'g-1' })
    const segunda = await entrarComGoogle({ sub: 'g-1' })

    expect(segunda.statusCode).toBe(200)
    expect(segunda.json().user.id).toBe(primeira.json().user.id)
  })

  describe('foto do Google', () => {
    const FOTO = 'https://lh3.googleusercontent.com/a/foto-1=s96-c'
    const FOTO_NOVA = 'https://lh3.googleusercontent.com/a/foto-2=s96-c'

    it('grava a foto na conta nova e devolve em fotoUrl', async () => {
      const resposta = await entrarComGoogle({ sub: 'g-1', picture: FOTO })

      expect(resposta.json().user.fotoUrl).toBe(FOTO)
      expect((await buscarUsuario('ana@gmail.com'))?.fotoUrl).toBe(FOTO)
    })

    it('atualiza a foto quando muda no Google', async () => {
      await entrarComGoogle({ sub: 'g-1', picture: FOTO })
      const resposta = await entrarComGoogle({ sub: 'g-1', picture: FOTO_NOVA })

      expect(resposta.json().user.fotoUrl).toBe(FOTO_NOVA)
      expect((await buscarUsuario('ana@gmail.com'))?.fotoUrl).toBe(FOTO_NOVA)
    })

    it('grava a foto ao vincular conta de mesmo email', async () => {
      await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: { name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' },
      })

      const resposta = await entrarComGoogle({ sub: 'g-1', picture: FOTO })

      expect(resposta.json().user.fotoUrl).toBe(FOTO)
    })

    it.each([
      ['http', 'http://lh3.googleusercontent.com/a/foto'],
      ['host de fora do Google', 'https://evil.example.com/foto.png'],
      ['host que só termina parecido', 'https://googleusercontent.com.evil.com/foto'],
      ['não é URL', 'javascript:alert(1)'],
    ])('ignora foto com %s e entra normalmente', async (_caso, picture) => {
      const resposta = await entrarComGoogle({ sub: 'g-1', picture })

      expect(resposta.statusCode).toBe(200)
      expect(resposta.json().user.fotoUrl).toBeNull()
    })

    it('conta criada por senha devolve fotoUrl null', async () => {
      const resposta = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: { name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' },
      })

      expect(resposta.json().fotoUrl).toBeNull()
    })
  })

  it('vincula a conta de mesmo email verificado e invalida a senha antiga', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    const resposta = await entrarComGoogle({ sub: 'g-1', email: 'ana@gmail.com' })
    expect(resposta.statusCode).toBe(200)
    expect((await buscarUsuario('ana@gmail.com'))?.googleId).toBe('g-1')

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'ana@gmail.com', password: 'senha-forte-1' },
    })
    expect(login.statusCode).toBe(401)
    expect((await buscarUsuario('ana@gmail.com'))?.password).toBeNull()
  })

  it('não vincula conta existente quando o email não é verificado', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' },
    })

    const resposta = await entrarComGoogle({ email: 'ana@gmail.com', email_verified: false })

    expect(resposta.statusCode).toBe(401)
    expect(resposta.json().message).toBe('E-mail do Google não verificado')
    expect((await buscarUsuario('ana@gmail.com'))?.googleId).toBeNull()
  })

  it('não cria conta nova com email não verificado', async () => {
    const resposta = await entrarComGoogle({ email: 'novo@exemplo.com', email_verified: false })

    expect(resposta.statusCode).toBe(401)
    expect(await buscarUsuario('novo@exemplo.com')).toBeUndefined()
  })

  it('recusa com 409 email já vinculado a outra conta Google', async () => {
    await entrarComGoogle({ sub: 'g-1', email: 'ana@gmail.com' })

    const resposta = await entrarComGoogle({ sub: 'g-2', email: 'ana@gmail.com' })

    expect(resposta.statusCode).toBe(409)
    expect(resposta.json().message).toBe('Conta já vinculada a outro login Google')
  })

  it('respeita MAX_USERS para conta nova', async () => {
    env.MAX_USERS = 1
    await entrarComGoogle({ sub: 'g-1', email: 'ana@gmail.com' })

    const resposta = await entrarComGoogle({ sub: 'g-2', email: 'bia@gmail.com' })

    expect(resposta.statusCode).toBe(403)
    expect(resposta.json().message).toBe('Limite de cadastros atingido')
  })

  it('vincula mesmo com MAX_USERS atingido', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Ana', email: 'ana@gmail.com', password: 'senha-forte-1' },
    })
    env.MAX_USERS = 1

    const resposta = await entrarComGoogle({ sub: 'g-1', email: 'ana@gmail.com' })

    expect(resposta.statusCode).toBe(200)
  })

  it('logins simultâneos com o mesmo token resultam no mesmo usuário', async () => {
    const credential = await assinarTokenGoogle({ sub: 'g-4', email: 'par@gmail.com' })
    const entrar = () =>
      app.inject({ method: 'POST', url: '/auth/google', payload: { credential } })

    const [a, b] = await Promise.all([entrar(), entrar()])

    expect(a.statusCode).toBe(200)
    expect(b.statusCode).toBe(200)
    expect(a.json().user.id).toBe(b.json().user.id)
  })

  it('recusa token inválido com 401 sem detalhar o motivo', async () => {
    const resposta = await entrarComGoogle({ aud: 'outro-app.apps.googleusercontent.com' })

    expect(resposta.statusCode).toBe(401)
    expect(resposta.json().message).toBe('Token do Google inválido')
  })

  it.each([
    ['sem credential', {}],
    ['credential vazio', { credential: '' }],
    ['credential longo demais', { credential: 'a'.repeat(4097) }],
  ])('responde 400 para body %s', async (_caso, payload) => {
    const resposta = await app.inject({ method: 'POST', url: '/auth/google', payload })
    expect(resposta.statusCode).toBe(400)
  })
})
