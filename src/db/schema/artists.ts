import { pgTable, text, uuid } from 'drizzle-orm/pg-core'

export const artists = pgTable('artists', {
  id:        uuid('id').primaryKey().defaultRandom(),
  spotifyId: text('spotify_id').notNull().unique(),
  name:      text('name').notNull(),
  imageUrl:  text('image_url'),
  genre:     text('genre'),
})
