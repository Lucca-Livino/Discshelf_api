import bcrypt from 'bcrypt'
import type { FastifyInstance } from 'fastify'
import { AppError } from '../shared/errors/AppError'
import { authRepository } from '../repositories/authRepository'
import { verificarTokenGoogle } from '../external/google/verificarTokenGoogle'
import type { IdentidadeGoogle } from '../external/google/verificarTokenGoogle'
import { env } from '../config/env'
import { ehViolacaoDeUnicidade } from '../db/erros'
import type { users } from '../db/schema'

// hash descartável: faz o login de email inexistente ou sem senha custar o mesmo que um real
const HASH_FICTICIO = '$2b$10$cFp49GVwIOedogNcDBr0DeuJON/WvvfPiFYjxfNLvqiS981Ab9Vyi'

type Usuario = typeof users.$inferSelect

function paraUsuarioPublico(user: Usuario) {
  const { password, googleId: _googleId, ...publico } = user
  return { ...publico, temSenha: password !== null }
}

export class AuthService {
  constructor(private readonly fastify: FastifyInstance) {}

  async register(data: { name: string; email: string; password: string }) {
    await this.garantirVagaDeCadastro()

    const existing = await authRepository.findByEmail(data.email)
    if (existing) throw new AppError('E-mail já cadastrado', 409)

    const hash = await bcrypt.hash(data.password, 10)
    const user = await authRepository.createUser({ ...data, password: hash })
    return paraUsuarioPublico(user)
  }

  async login(data: { email: string; password: string }) {
    const user = await authRepository.findByEmail(data.email)
    // conta só Google não tem senha: mesma resposta de credencial errada, sem revelar o motivo
    if (!user?.password) {
      await bcrypt.compare(data.password, HASH_FICTICIO)
      throw new AppError('Credenciais inválidas', 401)
    }

    const valid = await bcrypt.compare(data.password, user.password)
    if (!valid) throw new AppError('Credenciais inválidas', 401)

    return this.emitirSessao(user)
  }

  async loginGoogle(credential: string) {
    const identidade = await verificarTokenGoogle(credential)

    const jaVinculado = await authRepository.findByGoogleId(identidade.googleId)
    if (jaVinculado) return this.emitirSessao(await this.sincronizarFoto(jaVinculado, identidade))

    if (!identidade.emailVerificado) throw new AppError('E-mail do Google não verificado', 401)

    try {
      return await this.vincularOuCriar(identidade)
    } catch (erro) {
      if (!ehViolacaoDeUnicidade(erro)) throw erro
      // corrida: outra requisição vinculou/criou entre a consulta e a escrita
      const concorrente = await authRepository.findByGoogleId(identidade.googleId)
      if (concorrente) return this.emitirSessao(concorrente)
      throw new AppError('Conta já vinculada a outro login Google', 409)
    }
  }

  private async vincularOuCriar(identidade: IdentidadeGoogle) {
    const mesmoEmail = await authRepository.findByEmail(identidade.email)
    if (mesmoEmail) {
      // o cadastro por senha não verifica o email: a senha antiga pode ser de quem pré-criou
      // a conta, então o vínculo a descarta
      const vinculado = await authRepository.vincularGoogle(
        mesmoEmail.id,
        identidade.googleId,
        identidade.fotoUrl,
      )
      if (!vinculado) throw new AppError('Conta já vinculada a outro login Google', 409)
      return this.emitirSessao(vinculado)
    }

    await this.garantirVagaDeCadastro()
    const novo = await authRepository.createUser({
      name: identidade.nome,
      email: identidade.email,
      password: null,
      googleId: identidade.googleId,
      fotoUrl: identidade.fotoUrl,
    })
    return this.emitirSessao(novo)
  }

  /** A URL da foto muda quando o usuário troca a foto no Google. */
  private async sincronizarFoto(user: Usuario, identidade: IdentidadeGoogle) {
    if (user.fotoUrl === identidade.fotoUrl) return user
    return (await authRepository.atualizarFoto(user.id, identidade.fotoUrl)) ?? user
  }

  /** Teto de contas (env.MAX_USERS; 0 = sem limite). */
  private async garantirVagaDeCadastro() {
    if (env.MAX_USERS === 0) return
    const total = await authRepository.countUsers()
    if (total >= env.MAX_USERS) throw new AppError('Limite de cadastros atingido', 403)
  }

  private emitirSessao(user: Usuario) {
    const token = this.fastify.jwt.sign(
      { sub: user.id, role: user.role },
      { expiresIn: env.JWT_EXPIRES_IN },
    )
    return { token, user: paraUsuarioPublico(user) }
  }
}
