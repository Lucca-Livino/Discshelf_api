import { z } from 'zod'
import type { FastifyRequest, FastifyReply } from 'fastify'
import { AlbumService } from '../services/AlbumService'
import { ArtistService } from '../services/ArtistService'
import { TrackService } from '../services/TrackService'

const searchSchema = z.object({ q: z.string().min(1) })

const service = new AlbumService()
const artistService = new ArtistService()
const trackService = new TrackService()

export async function searchAlbumsHandler(request: FastifyRequest, reply: FastifyReply) {
  const { q } = searchSchema.parse(request.query)
  const albums = await service.searchAlbums(q)
  return reply.send(albums)
}

export async function getAlbumBySpotifyIdHandler(
  request: FastifyRequest<{ Params: { spotifyId: string } }>,
  reply: FastifyReply,
) {
  const album = await service.getAlbumBySpotifyId(request.params.spotifyId)
  return reply.send(album)
}

export async function getAlbumTracksHandler(
  request: FastifyRequest<{ Params: { spotifyId: string } }>,
  reply: FastifyReply,
) {
  const tracks = await service.getAlbumTracks(request.params.spotifyId)
  return reply.send(tracks)
}

export async function searchArtistsHandler(request: FastifyRequest, reply: FastifyReply) {
  const { q } = searchSchema.parse(request.query)
  return reply.send(await artistService.searchArtists(q))
}

export async function searchTracksHandler(request: FastifyRequest, reply: FastifyReply) {
  const { q } = searchSchema.parse(request.query)
  return reply.send(await trackService.searchTracks(q))
}
