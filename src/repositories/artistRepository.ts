import { eq } from 'drizzle-orm'
import { db } from '../db/index'
import { artists } from '../db/schema'

export const artistRepository = {
  async findBySpotifyId(spotifyId: string) {
    const r = await db.select().from(artists).where(eq(artists.spotifyId, spotifyId)).limit(1)
    return r[0] ?? null
  },
  async upsert(data: { spotifyId: string; name: string; imageUrl: string | null; genre: string | null }) {
    const r = await db
      .insert(artists)
      .values(data)
      .onConflictDoUpdate({
        target: artists.spotifyId,
        set: { name: data.name, imageUrl: data.imageUrl, genre: data.genre },
      })
      .returning()
    return r[0]!
  },
}
