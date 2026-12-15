import { and, count, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../db/index'
import { users } from '../db/schema'

export const authRepository = {
  async findByEmail(email: string) {
    const result = await db.select().from(users).where(sql`lower(${users.email}) = lower(${email})`).limit(1)
    return result[0] ?? null
  },

  async findByGoogleId(googleId: string) {
    const result = await db.select().from(users).where(eq(users.googleId, googleId)).limit(1)
    return result[0] ?? null
  },

  async countUsers() {
    const result = await db.select({ count: count() }).from(users)
    return result[0]?.count ?? 0
  },

  async createUser(data: typeof users.$inferInsert) {
    const result = await db.insert(users).values(data).returning()
    return result[0]!
  },

  async vincularGoogle(userId: string, googleId: string, fotoUrl: string | null) {
    const result = await db
      .update(users)
      .set({ googleId, fotoUrl, password: null, updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.googleId)))
      .returning()
    return result[0] ?? null
  },

  async atualizarFoto(userId: string, fotoUrl: string | null) {
    const result = await db
      .update(users)
      .set({ fotoUrl, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning()
    return result[0] ?? null
  },
}
