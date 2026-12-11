import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/db/index'
import { users } from '../src/db/schema'
import { ehViolacaoDeUnicidade } from '../src/db/erros'
import { limparBanco } from './helpers/app'

describe('ehViolacaoDeUnicidade', () => {
  beforeEach(limparBanco)

  it('reconhece o erro real de email duplicado', async () => {
    await db.insert(users).values({ name: 'Ana', email: 'ana@gmail.com', password: 'x' })
    let capturado: unknown
    try {
      await db.insert(users).values({ name: 'Ana 2', email: 'ana@gmail.com', password: 'x' })
    } catch (erro) {
      capturado = erro
    }
    expect(ehViolacaoDeUnicidade(capturado)).toBe(true)
  })

  it('ignora outros erros', () => {
    expect(ehViolacaoDeUnicidade(new Error('x'))).toBe(false)
    expect(ehViolacaoDeUnicidade(null)).toBe(false)
    expect(ehViolacaoDeUnicidade({ code: '23503' })).toBe(false)
  })
})
