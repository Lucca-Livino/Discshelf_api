import { pgTable, pgEnum, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const roleEnum = pgEnum('role', ['USER', 'ADMIN'])

export const users = pgTable('users', {
  id:        uuid('id').primaryKey().defaultRandom(),
  name:      text('name').notNull(),
  email:     text('email').notNull().unique(),
  // nulo em conta criada só pelo Google
  password:  text('password'),
  googleId:  text('google_id').unique(),
  // foto do Google, sincronizada a cada login por ele
  fotoUrl:   text('foto_url'),
  role:      roleEnum('role').default('USER').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})
