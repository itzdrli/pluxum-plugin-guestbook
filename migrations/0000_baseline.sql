CREATE SCHEMA IF NOT EXISTS "plugin_guestbook";
--> statement-breakpoint
CREATE TABLE "plugin_guestbook"."entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "entries_created_at_idx" ON "plugin_guestbook"."entries" ("created_at" DESC, "id");
--> statement-breakpoint
CREATE INDEX "entries_author_id_idx" ON "plugin_guestbook"."entries" ("author_id");
