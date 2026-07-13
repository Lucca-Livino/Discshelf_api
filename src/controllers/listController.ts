import { z } from 'zod'
import type { FastifyRequest, FastifyReply } from 'fastify'
import { ListService } from '../services/ListService'

const createListSchema = z.object({
  name:        z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  type:        z.enum(['album', 'artist', 'track']).default('album'),
})

const updateListSchema = z.object({
  name:        z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
})

const addAlbumSchema   = z.object({ spotifyId: z.string() })
const paginationSchema = z.object({
  page:  z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
})

const reorderSchema = z.object({ orderedIds: z.array(z.string().uuid()).min(1) })

type ListParams      = { Params: { id: string } }
type ListAlbumParams = { Params: { id: string; albumId: string } }

const service = new ListService()

export async function listAllHandler(request: FastifyRequest, reply: FastifyReply) {
  const data = await service.listAll(request.user.sub)
  return reply.send({ data })
}

export async function createListHandler(request: FastifyRequest, reply: FastifyReply) {
  const { name, description, type } = createListSchema.parse(request.body)
  const list = await service.createList(request.user.sub, name, description, type)
  return reply.status(201).send(list)
}

export async function getListHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  const list = await service.getList(request.user.sub, request.params.id)
  return reply.send({ list })
}

export async function updateListHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  const data = updateListSchema.parse(request.body)
  const list = await service.updateList(request.user.sub, request.params.id, data)
  return reply.send(list)
}

export async function deleteListHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  await service.deleteList(request.user.sub, request.params.id)
  return reply.status(204).send()
}

export async function addAlbumToListHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  const { spotifyId } = addAlbumSchema.parse(request.body)
  await service.addItemToList(request.user.sub, request.params.id, spotifyId)
  return reply.status(201).send()
}

export async function removeAlbumFromListHandler(
  request: FastifyRequest<ListAlbumParams>,
  reply: FastifyReply,
) {
  await service.removeItemFromList(request.user.sub, request.params.id, request.params.albumId)
  return reply.status(204).send()
}

export async function reorderListHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  const { orderedIds } = reorderSchema.parse(request.body)
  await service.reorderList(request.user.sub, request.params.id, orderedIds)
  return reply.status(204).send()
}

export async function getListAlbumsHandler(
  request: FastifyRequest<ListParams>,
  reply: FastifyReply,
) {
  const { page, limit } = paginationSchema.parse(request.query)
  const result = await service.getListAlbums(request.user.sub, request.params.id, { page, limit })
  return reply.send(result)
}
