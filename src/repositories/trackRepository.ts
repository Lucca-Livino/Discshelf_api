import { eq } from 'drizzle-orm'
import { db } from '../db/index'
import { tracks } from '../db/schema'

export const trackRepository = {
  async findBySpotifyId(spotifyId: string) {
    const r = await db.select().from(tracks).where(eq(tracks.spotifyId, spotifyId)).limit(1)
    return r[0] ?? null
  },
  async upsert(data: {
    spotifyId: string; name: string; artist: string
    albumTitle: string | null; coverUrl: string | null; durationMs: number | null
  }) {
    const r = await db
      .insert(tracks)
      .values(data)
      .onConflictDoUpdate({
        target: tracks.spotifyId,
        set: {
          name: data.name, artist: data.artist, albumTitle: data.albumTitle,
          coverUrl: data.coverUrl, durationMs: data.durationMs,
        },
      })
      .returning()
    return r[0]!
  },
}
