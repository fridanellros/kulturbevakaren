CREATE TABLE "person_events" (
	"person_id" integer NOT NULL,
	"event_id" integer NOT NULL,
	"reasons" jsonb NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"saved" boolean DEFAULT false NOT NULL,
	CONSTRAINT "person_events_person_id_event_id_pk" PRIMARY KEY("person_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "events_viewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "person_events" ADD CONSTRAINT "person_events_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_events" ADD CONSTRAINT "person_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "person_events_event_id_index" ON "person_events" USING btree ("event_id");