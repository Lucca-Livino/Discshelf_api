import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
import { env } from '../../config/env'
import { AppError } from '../../shared/errors/AppError'

const EMISSORES_GOOGLE = ['https://accounts.google.com', 'accounts.google.com']

const jwksGoogle = createRemoteJWKSet(new URL(env.GOOGLE_JWKS_URL))

const payloadGoogleSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email().max(254),
  email_verified: z.boolean(),
  name: z.string().max(200).optional(),
  picture: z.string().max(2048).optional(),
})

export interface IdentidadeGoogle {
  googleId: string
  email: string
  emailVerificado: boolean
  nome: string
  fotoUrl: string | null
}

// o front renderiza a URL direto num <img>: só https do CDN de fotos do Google
function fotoDoGoogle(picture: string | undefined) {
  if (!picture) return null
  try {
    const url = new URL(picture)
    const hostValido = url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com')
    return url.protocol === 'https:' && hostValido ? url.href : null
  } catch {
    return null
  }
}

export async function verificarTokenGoogle(credential: string): Promise<IdentidadeGoogle> {
  let payload: unknown
  try {
    ;({ payload } = await jwtVerify(credential, jwksGoogle, {
      issuer: EMISSORES_GOOGLE,
      audience: env.GOOGLE_CLIENT_ID,
      algorithms: ['RS256'],
    }))
  } catch {
    throw new AppError('Token do Google inválido', 401)
  }

  const resultado = payloadGoogleSchema.safeParse(payload)
  if (!resultado.success) throw new AppError('Token do Google inválido', 401)

  const { sub, email, email_verified, name, picture } = resultado.data
  const emailNormalizado = email.toLowerCase()
  return {
    googleId: sub,
    email: emailNormalizado,
    emailVerificado: email_verified,
    nome: name?.trim() || emailNormalizado.split('@')[0]!,
    fotoUrl: fotoDoGoogle(picture),
  }
}
