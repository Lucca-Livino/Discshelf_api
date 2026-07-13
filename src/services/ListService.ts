import { AlbumService } from './AlbumService'
import { ArtistService } from './ArtistService'
import { TrackService } from './TrackService'
import { AppError } from '../shared/errors/AppError'
import { listRepository } from '../repositories/listRepository'
import type { AlbumDTO } from '../models/albumModel'

const albumService = new AlbumService()
const artistService = new ArtistService()
const trackService = new TrackService()

export class ListService {
  async listAll(userId: string) {
    return listRepository.findAllByUser(userId)
  }

  async createList(userId: string, name: string, description?: string, type: 'album' | 'artist' | 'track' = 'album') {
    return listRepository.create({ userId, name, description, type })
  }

  async getList(userId: string, listId: string) {
    const base = await listRepository.findById(listId)
    if (!base) throw new AppError('Lista não encontrada', 404)
    if (base.userId !== userId) throw new AppError('Sem permissão para acessar esta lista', 403)

    if (base.type === 'artist') return listRepository.findByIdWithArtists(listId)
    if (base.type === 'track') return listRepository.findByIdWithTracks(listId)
    const albumList = await listRepository.findByIdWithAlbums(listId)
    return { ...albumList!, items: albumList!.albums, itemCount: albumList!.albumCount }
  }

  async updateList(userId: string, listId: string, data: { name?: string; description?: string | null }) {
    const list = await this._requireOwned(userId, listId)
    return listRepository.update(list.id, data)
  }

  async deleteList(userId: string, listId: string): Promise<void> {
    await this._requireOwned(userId, listId)
    await listRepository.delete(listId)
  }

  async addAlbumToList(userId: string, listId: string, spotifyId: string): Promise<void> {
    await this._requireOwned(userId, listId)

    const album = await albumService.getAlbumBySpotifyId(spotifyId)

    const exists = await listRepository.albumExistsInList(listId, album.id)
    if (exists) throw new AppError('Álbum já está nesta lista', 409)

    await listRepository.addAlbum(listId, album.id)
  }

  async removeAlbumFromList(userId: string, listId: string, albumId: string): Promise<void> {
    await this._requireOwned(userId, listId)

    const exists = await listRepository.albumExistsInList(listId, albumId)
    if (!exists) throw new AppError('Álbum não encontrado nesta lista', 404)

    await listRepository.removeAlbum(listId, albumId)
  }

  async addItemToList(userId: string, listId: string, spotifyId: string): Promise<void> {
    const list = await this._requireOwned(userId, listId)
    if (list.type === 'artist') {
      const a = await artistService.getArtistBySpotifyId(spotifyId)
      if (await listRepository.artistExistsInList(listId, a.id)) throw new AppError('Artista já está nesta lista', 409)
      return listRepository.addArtist(listId, a.id)
    }
    if (list.type === 'track') {
      const t = await trackService.getTrackBySpotifyId(spotifyId)
      if (await listRepository.trackExistsInList(listId, t.id)) throw new AppError('Faixa já está nesta lista', 409)
      return listRepository.addTrack(listId, t.id)
    }
    const album = await albumService.getAlbumBySpotifyId(spotifyId)
    if (await listRepository.albumExistsInList(listId, album.id)) throw new AppError('Álbum já está nesta lista', 409)
    return listRepository.addAlbum(listId, album.id)
  }

  async removeItemFromList(userId: string, listId: string, itemId: string): Promise<void> {
    const list = await this._requireOwned(userId, listId)
    if (list.type === 'artist') {
      if (!await listRepository.artistExistsInList(listId, itemId)) throw new AppError('Item não encontrado', 404)
      return listRepository.removeArtist(listId, itemId)
    }
    if (list.type === 'track') {
      if (!await listRepository.trackExistsInList(listId, itemId)) throw new AppError('Item não encontrado', 404)
      return listRepository.removeTrack(listId, itemId)
    }
    if (!await listRepository.albumExistsInList(listId, itemId)) throw new AppError('Item não encontrado', 404)
    return listRepository.removeAlbum(listId, itemId)
  }

  async getListAlbums(
    userId: string,
    listId: string,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ data: AlbumDTO[]; total: number; page: number; limit: number }> {
    await this._requireOwned(userId, listId)

    const offset = (page - 1) * limit
    const [data, total] = await Promise.all([
      listRepository.findAlbums(listId, { offset, limit }),
      listRepository.countAlbums(listId),
    ])

    return { data, total, page, limit }
  }

  async reorderList(userId: string, listId: string, orderedIds: string[]): Promise<void> {
    const list = await this._requireOwned(userId, listId)
    const current =
      list.type === 'artist' ? await listRepository.findArtistIds(listId)
      : list.type === 'track' ? await listRepository.findTrackIds(listId)
      : await listRepository.findAlbumIds(listId)
    if (
      orderedIds.length !== current.length ||
      new Set(orderedIds).size !== orderedIds.length ||
      !orderedIds.every((id) => current.includes(id))
    ) {
      throw new AppError('Lista de ids inválida para reorder', 400)
    }
    if (list.type === 'artist') return listRepository.reorderArtists(listId, orderedIds)
    if (list.type === 'track') return listRepository.reorderTracks(listId, orderedIds)
    return listRepository.reorderAlbums(listId, orderedIds)
  }

  private async _requireOwned(userId: string, listId: string) {
    const list = await listRepository.findById(listId)
    if (!list) throw new AppError('Lista não encontrada', 404)
    if (list.userId !== userId) throw new AppError('Sem permissão para acessar esta lista', 403)
    return list
  }
}
