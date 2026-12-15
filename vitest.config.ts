import { defineConfig } from 'vitest/config'
import { GOOGLE_CLIENT_ID_TESTE, URL_BANCO_TESTE } from './tests/config-teste.ts'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/setup.ts'],
    // um arquivo por vez: todos compartilham o mesmo banco de teste
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: URL_BANCO_TESTE,
      JWT_SECRET: 'segredo-de-teste-com-tamanho-suficiente',
      SPOTIFY_CLIENT_ID: 'spotify-teste',
      SPOTIFY_CLIENT_SECRET: 'spotify-teste',
      GOOGLE_CLIENT_ID: GOOGLE_CLIENT_ID_TESTE,
      MAX_USERS: '0',
    },
  },
})
