import { pgTable, text, integer, uuid } from 'drizzle-orm/pg-core'

export const tracks = pgTable('tracks', {
  id:         uuid('id').primaryKey().defaultRandom(),
  spotifyId:  text('spotify_id').notNull().unique(),
  name:       text('name').notNull(),
  artist:     text('artist').notNull(),
  albumTitle: text('album_title'),
  coverUrl:   text('cover_url'),
  durationMs: integer('duration_ms'),
})
