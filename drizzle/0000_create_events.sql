CREATE TABLE "events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"venue_name" text,
	"city" text,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"url" text,
	"types" text[] NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "events_source_external_id_unique" UNIQUE("source","external_id")
);
--> statement-breakpoint
CREATE INDEX "events_end_date_index" ON "events" USING btree ("end_date");