ALTER TABLE "events" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "region" text DEFAULT 'stockholm' NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "follows_elsewhere" boolean DEFAULT false NOT NULL;