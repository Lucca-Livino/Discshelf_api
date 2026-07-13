-- Correção de dados: backfill de `position` foi originalmente gravado com
-- ORDER BY added_at ASC (mais antigo no topo), invertendo a ordem "mais novo
-- primeiro" usada pelos inserts (novo item entra em position 0).
--
-- Este script regrava `position` com ORDER BY added_at DESC, alinhando com a
-- lógica de insert e a ordenação asc(position) das queries de GET.
--
-- Idempotente: pode rodar múltiplas vezes; sempre reflete o added_at atual.
-- Rodar apenas se o backfill original (migration 0003) já foi aplicado ASC.
--
-- Uso: psql "$DATABASE_URL" -f scripts/repair-position-backfill.sql

BEGIN;

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY added_at DESC) - 1 AS pos
  FROM list_albums
)
UPDATE list_albums SET position = ranked.pos FROM ranked WHERE list_albums.id = ranked.id;

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY added_at DESC) - 1 AS pos
  FROM catalog_entries
)
UPDATE catalog_entries SET position = ranked.pos FROM ranked WHERE catalog_entries.id = ranked.id;

COMMIT;
