import { describe, expect, it } from 'vitest'
import { verificarTokenGoogle } from '../src/external/google/verificarTokenGoogle'
import { AppError } from '../src/shared/errors/AppError'
import { assinarTokenGoogle, assinarTokenHs256, chaveDesconhecida } from './helpers/google'

async function erroDe(promessa: Promise<unknown>) {
  try {
    await promessa
  } catch (erro) {
    return erro
  }
  throw new Error('era esperado erro')
}

describe('verificarTokenGoogle', () => {
  it('devolve a identidade de um token válido', async () => {
    const token = await assinarTokenGoogle({
      sub: 'g-1',
      email: 'bia@gmail.com',
      name: 'Bia',
      picture: 'https://lh3.googleusercontent.com/a/bia',
    })
    await expect(verificarTokenGoogle(token)).resolves.toEqual({
      googleId: 'g-1',
      email: 'bia@gmail.com',
      emailVerificado: true,
      nome: 'Bia',
      fotoUrl: 'https://lh3.googleusercontent.com/a/bia',
    })
  })

  it('usa a parte local do email quando o token não traz nome', async () => {
    const token = await assinarTokenGoogle({ email: 'carlos.lima@gmail.com', name: undefined })
    const identidade = await verificarTokenGoogle(token)
    expect(identidade.nome).toBe('carlos.lima')
  })

  it('usa o fallback quando o nome é vazio', async () => {
    const token = await assinarTokenGoogle({ email: 'dani@gmail.com', name: '   ' })
    const identidade = await verificarTokenGoogle(token)
    expect(identidade.nome).toBe('dani')
    const vazio = await verificarTokenGoogle(
      await assinarTokenGoogle({ email: 'dani@gmail.com', name: '' }),
    )
    expect(vazio.nome).toBe('dani')
  })

  it('repassa email_verified false', async () => {
    const token = await assinarTokenGoogle({ email_verified: false })
    await expect(verificarTokenGoogle(token)).resolves.toMatchObject({ emailVerificado: false })
  })

  it('devolve o email em minúsculas', async () => {
    const token = await assinarTokenGoogle({ email: 'Bia@Gmail.COM' })
    await expect(verificarTokenGoogle(token)).resolves.toMatchObject({ email: 'bia@gmail.com' })
  })

  it('aceita o emissor sem https', async () => {
    const token = await assinarTokenGoogle({ iss: 'accounts.google.com' })
    await expect(verificarTokenGoogle(token)).resolves.toMatchObject({ googleId: 'google-123' })
  })

  it.each([
    ['audience de outro app', () => assinarTokenGoogle({ aud: 'outro-app.apps.googleusercontent.com' })],
    ['emissor falso', () => assinarTokenGoogle({ iss: 'https://evil.example.com' })],
    ['token expirado', () => assinarTokenGoogle({ exp: Math.floor(Date.now() / 1000) - 60 })],
    ['assinado por chave desconhecida', () => assinarTokenGoogle({}, chaveDesconhecida.privateKey)],
    ['algoritmo HS256', () => assinarTokenHs256()],
    ['sem email_verified', () => assinarTokenGoogle({ email_verified: undefined })],
    ['email longo demais', () => assinarTokenGoogle({ email: `${'a'.repeat(250)}@gmail.com` })],
    ['sem email', () => assinarTokenGoogle({ email: undefined })],
    ['lixo no lugar do token', async () => 'nao.e.jwt'],
  ])('recusa %s com 401', async (_caso, gerar) => {
    const erro = await erroDe(verificarTokenGoogle(await gerar()))
    expect(erro).toBeInstanceOf(AppError)
    expect(erro).toMatchObject({ statusCode: 401, message: 'Token do Google inválido' })
  })
})
