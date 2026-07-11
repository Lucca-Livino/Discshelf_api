import { pgTable, timestamp, uuid, integer, unique } from 'drizzle-orm/pg-core'
import { lists } from './lists'
import { artists } from './artists'

export const listArtists = pgTable('list_artists', {
  id:       uuid('id').primaryKey().defaultRandom(),
  listId:   uuid('list_id').notNull().references(() => lists.id,   { onDelete: 'cascade' }),
  artistId: uuid('artist_id').notNull().references(() => artists.id, { onDelete: 'cascade' }),
  position: integer('position').notNull().default(0),
  addedAt:  timestamp('added_at').defaultNow().notNull(),
}, (t) => [unique().on(t.listId, t.artistId)])
