import { afterAll } from 'vitest'
import { iniciarJwksFake } from './helpers/google'

// Este arquivo (e helpers/google.ts) não pode importar nada de src/: src/config/env.ts lê
// GOOGLE_JWKS_URL no import, e importar antes da variável abaixo faria os testes usarem o JWKS
// real do Google.
const jwks = await iniciarJwksFake()
process.env.GOOGLE_JWKS_URL = jwks.url

afterAll(async () => {
  await jwks.fechar()
})
