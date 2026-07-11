import { eq, and, count, asc, max, sql, inArray } from 'drizzle-orm'
import { db } from '../db/index'
import { lists, listAlbums, albums, listArtists, artists, listTracks, tracks } from '../db/schema'

export const listRepository = {
  async findAllByUser(userId: string) {
    const rows = await db
      .select({
        id:          lists.id,
        userId:      lists.userId,
        name:        lists.name,
        description: lists.description,
        type:        lists.type,
        createdAt:   lists.createdAt,
        updatedAt:   lists.updatedAt,
      })
      .from(lists)
      .where(eq(lists.userId, userId))

    const albumIds  = rows.filter((r) => r.type !== 'artist' && r.type !== 'track').map((r) => r.id)
    const artistIds = rows.filter((r) => r.type === 'artist').map((r) => r.id)
    const trackIds  = rows.filter((r) => r.type === 'track').map((r) => r.id)

    // Batch por tipo (window function p/ top-4 + GROUP BY p/ count) evita N+1.
    const [albumSum, artistSum, trackSum] = await Promise.all([
      this._summarize(albumIds,  'album'),
      this._summarize(artistIds, 'artist'),
      this._summarize(trackIds,  'track'),
    ])

    return rows.map((row) => {
      const sum = row.type === 'artist' ? artistSum : row.type === 'track' ? trackSum : albumSum
      return { ...row, albumCount: sum.counts.get(row.id) ?? 0, albums: sum.covers.get(row.id) ?? [] }
    })
  },

  async _summarize(listIds: string[], type: 'album' | 'artist' | 'track') {
    type Cover = { coverUrl: string | null; title: string }
    const covers = new Map<string, Cover[]>()
    const counts = new Map<string, number>()
    if (listIds.length === 0) return { covers, counts }

    const junction = type === 'artist' ? listArtists : type === 'track' ? listTracks : listAlbums
    const listIdCol = junction.listId

    // top-4 por lista via row_number(); coverUrl/title mapeados conforme o tipo
    const ranked =
      type === 'artist'
        ? db
            .select({
              listId: listArtists.listId,
              coverUrl: artists.imageUrl,
              title: artists.name,
              rn: sql<number>`row_number() over (partition by ${listArtists.listId} order by ${listArtists.position})`.as('rn'),
            })
            .from(listArtists)
            .innerJoin(artists, eq(listArtists.artistId, artists.id))
            .where(inArray(listArtists.listId, listIds))
            .as('ranked')
        : type === 'track'
        ? db
            .select({
              listId: listTracks.listId,
              coverUrl: tracks.coverUrl,
              title: tracks.name,
              rn: sql<number>`row_number() over (partition by ${listTracks.listId} order by ${listTracks.position})`.as('rn'),
            })
            .from(listTracks)
            .innerJoin(tracks, eq(listTracks.trackId, tracks.id))
            .where(inArray(listTracks.listId, listIds))
            .as('ranked')
        : db
            .select({
              listId: listAlbums.listId,
              coverUrl: albums.coverUrl,
              title: albums.title,
              rn: sql<number>`row_number() over (partition by ${listAlbums.listId} order by ${listAlbums.position})`.as('rn'),
            })
            .from(listAlbums)
            .innerJoin(albums, eq(listAlbums.albumId, albums.id))
            .where(inArray(listAlbums.listId, listIds))
            .as('ranked')

    const [coverRows, countRows] = await Promise.all([
      db
        .select({ listId: ranked.listId, coverUrl: ranked.coverUrl, title: ranked.title })
        .from(ranked)
        .where(sql`${ranked.rn} <= 4`)
        .orderBy(ranked.listId, ranked.rn),
      db
        .select({ listId: listIdCol, count: count() })
        .from(junction)
        .where(inArray(listIdCol, listIds))
        .groupBy(listIdCol),
    ])

    for (const r of coverRows) {
      const arr = covers.get(r.listId) ?? []
      arr.push({ coverUrl: r.coverUrl, title: r.title })
      covers.set(r.listId, arr)
    }
    for (const r of countRows) counts.set(r.listId, r.count)

    return { covers, counts }
  },

  async findById(id: string) {
    const result = await db.select().from(lists).where(eq(lists.id, id)).limit(1)
    return result[0] ?? null
  },

  async findByIdWithAlbums(id: string) {
    const listRow = await db.select().from(lists).where(eq(lists.id, id)).limit(1)
    if (!listRow[0]) return null

    const albumRows = await db
      .select({
        id:        albums.id,
        spotifyId: albums.spotifyId,
        title:     albums.title,
        artist:    albums.artist,
        year:      albums.year,
        coverUrl:  albums.coverUrl,
        genre:     albums.genre,
      })
      .from(listAlbums)
      .innerJoin(albums, eq(listAlbums.albumId, albums.id))
      .where(eq(listAlbums.listId, id))
      .orderBy(asc(listAlbums.position))

    return { ...listRow[0], albums: albumRows, albumCount: albumRows.length }
  },

  async create(data: { userId: string; name: string; description?: string; type?: string }) {
    const result = await db.insert(lists).values(data).returning()
    return result[0]!
  },

  async update(id: string, data: { name?: string; description?: string | null }) {
    const result = await db
      .update(lists)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(lists.id, id))
      .returning()
    return result[0]!
  },

  async delete(id: string) {
    await db.delete(lists).where(eq(lists.id, id))
  },

  async addAlbum(listId: string, albumId: string) {
    // novo álbum entra no topo (mais novo primeiro): empurra os existentes +1, insere em 0
    await db.transaction(async (tx) => {
      await tx
        .update(listAlbums)
        .set({ position: sql`${listAlbums.position} + 1` })
        .where(eq(listAlbums.listId, listId))
      await tx.insert(listAlbums).values({ listId, albumId, position: 0 })
    })
  },

  async reorderAlbums(listId: string, orderedAlbumIds: string[]) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedAlbumIds.length; i++) {
        await tx
          .update(listAlbums)
          .set({ position: i })
          .where(and(eq(listAlbums.listId, listId), eq(listAlbums.albumId, orderedAlbumIds[i]!)))
      }
    })
  },

  async findAlbumIds(listId: string) {
    const rows = await db
      .select({ albumId: listAlbums.albumId })
      .from(listAlbums)
      .where(eq(listAlbums.listId, listId))
    return rows.map((r) => r.albumId)
  },

  async removeAlbum(listId: string, albumId: string) {
    await db.delete(listAlbums).where(
      and(eq(listAlbums.listId, listId), eq(listAlbums.albumId, albumId)),
    )
  },

  async findAlbums(listId: string, { offset, limit }: { offset: number; limit: number }) {
    return db
      .select({
        id:        albums.id,
        spotifyId: albums.spotifyId,
        title:     albums.title,
        artist:    albums.artist,
        year:      albums.year,
        coverUrl:  albums.coverUrl,
        genre:     albums.genre,
      })
      .from(listAlbums)
      .innerJoin(albums, eq(listAlbums.albumId, albums.id))
      .where(eq(listAlbums.listId, listId))
      .orderBy(asc(listAlbums.position))
      .limit(limit)
      .offset(offset)
  },

  async countAlbums(listId: string) {
    const result = await db
      .select({ count: count() })
      .from(listAlbums)
      .where(eq(listAlbums.listId, listId))
    return result[0]?.count ?? 0
  },

  async albumExistsInList(listId: string, albumId: string) {
    const result = await db
      .select({ id: listAlbums.id })
      .from(listAlbums)
      .where(and(eq(listAlbums.listId, listId), eq(listAlbums.albumId, albumId)))
      .limit(1)
    return result.length > 0
  },

  async findByIdWithArtists(id: string) {
    const listRow = await db.select().from(lists).where(eq(lists.id, id)).limit(1)
    if (!listRow[0]) return null
    const rows = await db
      .select({
        id: artists.id, spotifyId: artists.spotifyId, name: artists.name,
        imageUrl: artists.imageUrl, genre: artists.genre,
      })
      .from(listArtists)
      .innerJoin(artists, eq(listArtists.artistId, artists.id))
      .where(eq(listArtists.listId, id))
      .orderBy(asc(listArtists.position))
    return { ...listRow[0], items: rows, itemCount: rows.length }
  },

  async addArtist(listId: string, artistId: string) {
    const maxRow = await db.select({ m: max(listArtists.position) }).from(listArtists).where(eq(listArtists.listId, listId))
    await db.insert(listArtists).values({ listId, artistId, position: (maxRow[0]?.m ?? -1) + 1 })
  },

  async removeArtist(listId: string, artistId: string) {
    await db.delete(listArtists).where(and(eq(listArtists.listId, listId), eq(listArtists.artistId, artistId)))
  },

  async artistExistsInList(listId: string, artistId: string) {
    const r = await db.select({ id: listArtists.id }).from(listArtists)
      .where(and(eq(listArtists.listId, listId), eq(listArtists.artistId, artistId))).limit(1)
    return r.length > 0
  },

  async findArtistIds(listId: string) {
    const rows = await db.select({ artistId: listArtists.artistId }).from(listArtists).where(eq(listArtists.listId, listId))
    return rows.map((r) => r.artistId)
  },

  async reorderArtists(listId: string, orderedIds: string[]) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.update(listArtists).set({ position: i })
          .where(and(eq(listArtists.listId, listId), eq(listArtists.artistId, orderedIds[i]!)))
      }
    })
  },

  async findByIdWithTracks(id: string) {
    const listRow = await db.select().from(lists).where(eq(lists.id, id)).limit(1)
    if (!listRow[0]) return null
    const rows = await db
      .select({
        id: tracks.id, spotifyId: tracks.spotifyId, name: tracks.name, artist: tracks.artist,
        albumTitle: tracks.albumTitle, coverUrl: tracks.coverUrl, durationMs: tracks.durationMs,
      })
      .from(listTracks)
      .innerJoin(tracks, eq(listTracks.trackId, tracks.id))
      .where(eq(listTracks.listId, id))
      .orderBy(asc(listTracks.position))
    return { ...listRow[0], items: rows, itemCount: rows.length }
  },

  async addTrack(listId: string, trackId: string) {
    const maxRow = await db.select({ m: max(listTracks.position) }).from(listTracks).where(eq(listTracks.listId, listId))
    await db.insert(listTracks).values({ listId, trackId, position: (maxRow[0]?.m ?? -1) + 1 })
  },

  async removeTrack(listId: string, trackId: string) {
    await db.delete(listTracks).where(and(eq(listTracks.listId, listId), eq(listTracks.trackId, trackId)))
  },

  async trackExistsInList(listId: string, trackId: string) {
    const r = await db.select({ id: listTracks.id }).from(listTracks)
      .where(and(eq(listTracks.listId, listId), eq(listTracks.trackId, trackId))).limit(1)
    return r.length > 0
  },

  async findTrackIds(listId: string) {
    const rows = await db.select({ trackId: listTracks.trackId }).from(listTracks).where(eq(listTracks.listId, listId))
    return rows.map((r) => r.trackId)
  },

  async reorderTracks(listId: string, orderedIds: string[]) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.update(listTracks).set({ position: i })
          .where(and(eq(listTracks.listId, listId), eq(listTracks.trackId, orderedIds[i]!)))
      }
    })
  },
}
