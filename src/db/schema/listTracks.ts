import { pgTable, timestamp, uuid, integer, unique } from 'drizzle-orm/pg-core'
import { lists } from './lists'
import { tracks } from './tracks'

export const listTracks = pgTable('list_tracks', {
  id:       uuid('id').primaryKey().defaultRandom(),
  listId:   uuid('list_id').notNull().references(() => lists.id,  { onDelete: 'cascade' }),
  trackId:  uuid('track_id').notNull().references(() => tracks.id, { onDelete: 'cascade' }),
  position: integer('position').notNull().default(0),
  addedAt:  timestamp('added_at').defaultNow().notNull(),
}, (t) => [unique().on(t.listId, t.trackId)])
