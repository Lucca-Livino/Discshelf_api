import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { criarApp } from './helpers/app'

describe('GET /health', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    app = await criarApp()
  })

  afterEach(async () => {
    await app.close()
  })

  it('responde ok com a app real montada', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/health' })
    expect(resposta.statusCode).toBe(200)
    expect(resposta.json()).toMatchObject({ status: 'ok' })
  })
})
