import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { GOOGLE_CLIENT_ID_TESTE } from '../config-teste'

const KID = 'chave-teste'

const chaves = await generateKeyPair('RS256')
/** Par RS256 que o JWKS fake NÃO publica: assinatura com ela deve falhar. */
export const chaveDesconhecida = await generateKeyPair('RS256')

type ChavePrivada = (typeof chaves)['privateKey']

export interface ClaimsGoogle {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
  aud?: string
  iss?: string
  /** Epoch em segundos. Padrão: daqui a 1 hora. */
  exp?: number
}

export async function assinarTokenGoogle(
  claims: ClaimsGoogle = {},
  chavePrivada: ChavePrivada = chaves.privateKey,
): Promise<string> {
  const { aud = GOOGLE_CLIENT_ID_TESTE, iss = 'https://accounts.google.com', exp, ...resto } = claims
  return new SignJWT({
    sub: 'google-123',
    email: 'ana@gmail.com',
    email_verified: true,
    name: 'Ana Souza',
    ...resto,
  })
    .setProtectedHeader({ alg: 'RS256', kid: KID })
    .setIssuer(iss)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(exp ?? '1h')
    .sign(chavePrivada)
}

/** Token com algoritmo simétrico: a API deve recusar (só aceita RS256). */
export async function assinarTokenHs256(): Promise<string> {
  return new SignJWT({ sub: 'google-123', email: 'ana@gmail.com', email_verified: true })
    .setProtectedHeader({ alg: 'HS256', kid: KID })
    .setIssuer('https://accounts.google.com')
    .setAudience(GOOGLE_CLIENT_ID_TESTE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode('segredo-qualquer-com-32-bytes-ou-mais!!'))
}

export async function iniciarJwksFake() {
  const jwk = { ...(await exportJWK(chaves.publicKey)), kid: KID, alg: 'RS256', use: 'sig' }
  const servidor = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ keys: [jwk] }))
  })
  await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve))
  const { port } = servidor.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}/certs`,
    fechar: () => new Promise<void>((resolve) => servidor.close(() => resolve())),
  }
}
