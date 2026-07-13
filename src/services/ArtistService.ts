import { SpotifyClient } from '../external/spotify/spotifyClient'
import { SpotifyService, type SpotifyArtist } from '../external/spotify/SpotifyService'
import { artistRepository } from '../repositories/artistRepository'

const spotifyService = new SpotifyService(new SpotifyClient())

function pickImage(images: SpotifyArtist['images']): string | null {
  if (!images || images.length === 0) return null
  return images.reduce((a, b) => (b.width > a.width ? b : a)).url
}

function toArtistResult(a: SpotifyArtist) {
  return { id: '', spotifyId: a.id, name: a.name, imageUrl: pickImage(a.images), genre: a.genres?.[0] ?? null }
}

export class ArtistService {
  async searchArtists(query: string) {
    const items = await spotifyService.searchArtists(query)
    return items.map(toArtistResult)
  }

  async getArtistBySpotifyId(spotifyId: string) {
    const cached = await artistRepository.findBySpotifyId(spotifyId)
    if (cached) return cached
    const a = await spotifyService.getArtistById(spotifyId)
    return artistRepository.upsert({
      spotifyId: a.id, name: a.name, imageUrl: pickImage(a.images), genre: a.genres?.[0] ?? null,
    })
  }
}
