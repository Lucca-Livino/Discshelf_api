CREATE TABLE "artists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"spotify_id" text NOT NULL,
	"name" text NOT NULL,
	"image_url" text,
	"genre" text,
	CONSTRAINT "artists_spotify_id_unique" UNIQUE("spotify_id")
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"spotify_id" text NOT NULL,
	"name" text NOT NULL,
	"artist" text NOT NULL,
	"album_title" text,
	"cover_url" text,
	"duration_ms" integer,
	CONSTRAINT "tracks_spotify_id_unique" UNIQUE("spotify_id")
);
--> statement-breakpoint
CREATE TABLE "list_artists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"artist_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "list_artists_list_id_artist_id_unique" UNIQUE("list_id","artist_id")
);
--> statement-breakpoint
CREATE TABLE "list_tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"track_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "list_tracks_list_id_track_id_unique" UNIQUE("list_id","track_id")
);
--> statement-breakpoint
ALTER TABLE "catalog_entries" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "description" text;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "type" text DEFAULT 'album' NOT NULL;--> statement-breakpoint
ALTER TABLE "list_albums" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "list_artists" ADD CONSTRAINT "list_artists_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_artists" ADD CONSTRAINT "list_artists_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_tracks" ADD CONSTRAINT "list_tracks_list_id_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_tracks" ADD CONSTRAINT "list_tracks_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;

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