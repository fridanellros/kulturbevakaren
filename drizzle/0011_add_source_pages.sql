CREATE TABLE "source_pages" (
	"source" text NOT NULL,
	"url" text NOT NULL,
	"lastmod" text NOT NULL,
	"facts" jsonb,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "source_pages_source_url_pk" PRIMARY KEY("source","url")
);
