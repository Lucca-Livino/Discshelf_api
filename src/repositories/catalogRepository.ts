import { eq, and, count, asc, sql } from 'drizzle-orm'
import { db } from '../db/index'
import { catalogEntries, albums, reviews } from '../db/schema'

export const catalogRepository = {
  async findAllByUser(userId: string, { offset, limit }: { offset: number; limit: number }) {
    return db
      .select({
        id:      catalogEntries.id,
        albumId: catalogEntries.albumId,
        addedAt: catalogEntries.addedAt,
        album: {
          id:        albums.id,
          spotifyId: albums.spotifyId,
          title:     albums.title,
          artist:    albums.artist,
          year:      albums.year,
          coverUrl:  albums.coverUrl,
          genre:     albums.genre,
        },
        reviewId: reviews.id,
      })
      .from(catalogEntries)
      .innerJoin(albums, eq(catalogEntries.albumId, albums.id))
      .leftJoin(reviews, eq(reviews.catalogEntryId, catalogEntries.id))
      .where(eq(catalogEntries.userId, userId))
      .orderBy(asc(catalogEntries.position))
      .limit(limit)
      .offset(offset)
  },

  async findByUserAndAlbum(userId: string, albumId: string) {
    const result = await db
      .select()
      .from(catalogEntries)
      .where(and(eq(catalogEntries.userId, userId), eq(catalogEntries.albumId, albumId)))
      .limit(1)
    return result[0] ?? null
  },

  async findById(id: string) {
    const result = await db.select().from(catalogEntries).where(eq(catalogEntries.id, id)).limit(1)
    return result[0] ?? null
  },

  async create(data: { userId: string; albumId: string }) {
    // novo álbum entra no topo (mais novo primeiro): empurra os existentes +1, insere em 0
    return db.transaction(async (tx) => {
      await tx
        .update(catalogEntries)
        .set({ position: sql`${catalogEntries.position} + 1` })
        .where(eq(catalogEntries.userId, data.userId))
      const result = await tx.insert(catalogEntries).values({ ...data, position: 0 }).returning()
      return result[0]!
    })
  },

  async delete(id: string) {
    await db.delete(catalogEntries).where(eq(catalogEntries.id, id))
  },

  async countByUser(userId: string) {
    const result = await db
      .select({ count: count() })
      .from(catalogEntries)
      .where(eq(catalogEntries.userId, userId))
    return result[0]?.count ?? 0
  },

  async findAllByUserFull(userId: string) {
    return db
      .select({
        id:      catalogEntries.id,
        albumId: catalogEntries.albumId,
        addedAt: catalogEntries.addedAt,
        album: {
          id:        albums.id,
          spotifyId: albums.spotifyId,
          title:     albums.title,
          artist:    albums.artist,
          year:      albums.year,
          coverUrl:  albums.coverUrl,
          genre:     albums.genre,
        },
        reviewId: reviews.id,
      })
      .from(catalogEntries)
      .innerJoin(albums, eq(catalogEntries.albumId, albums.id))
      .leftJoin(reviews, eq(reviews.catalogEntryId, catalogEntries.id))
      .where(eq(catalogEntries.userId, userId))
      .orderBy(asc(catalogEntries.position))
  },

  async reorder(userId: string, orderedEntryIds: string[]) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedEntryIds.length; i++) {
        await tx
          .update(catalogEntries)
          .set({ position: i })
          .where(and(eq(catalogEntries.userId, userId), eq(catalogEntries.id, orderedEntryIds[i]!)))
      }
    })
  },

  async findEntryIds(userId: string) {
    const rows = await db
      .select({ id: catalogEntries.id })
      .from(catalogEntries)
      .where(eq(catalogEntries.userId, userId))
    return rows.map((r) => r.id)
  },
}
