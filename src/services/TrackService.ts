import { SpotifyClient } from '../external/spotify/spotifyClient'
import { SpotifyService, type SpotifyTrackFull } from '../external/spotify/SpotifyService'
import { trackRepository } from '../repositories/trackRepository'

const spotifyService = new SpotifyService(new SpotifyClient())

function pickCover(images: SpotifyTrackFull['album']['images']): string | null {
  if (!images || images.length === 0) return null
  return images.reduce((a, b) => (b.width > a.width ? b : a)).url
}

function toTrackResult(t: SpotifyTrackFull) {
  return {
    id: '', spotifyId: t.id, name: t.name,
    artist: t.artists[0]?.name ?? '',
    albumTitle: t.album?.name ?? null,
    coverUrl: pickCover(t.album?.images ?? []),
    durationMs: t.duration_ms,
  }
}

export class TrackService {
  async searchTracks(query: string) {
    const items = await spotifyService.searchTracks(query)
    return items.map(toTrackResult)
  }

  async getTrackBySpotifyId(spotifyId: string) {
    const cached = await trackRepository.findBySpotifyId(spotifyId)
    if (cached) return cached
    const t = await spotifyService.getTrackById(spotifyId)
    return trackRepository.upsert({
      spotifyId: t.id, name: t.name, artist: t.artists[0]?.name ?? '',
      albumTitle: t.album?.name ?? null, coverUrl: pickCover(t.album?.images ?? []),
      durationMs: t.duration_ms,
    })
  }
}
