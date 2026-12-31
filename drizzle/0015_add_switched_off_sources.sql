CREATE TABLE "switched_off_sources" (
	"user_id" text NOT NULL,
	"source_id" text NOT NULL,
	CONSTRAINT "switched_off_sources_user_id_source_id_pk" PRIMARY KEY("user_id","source_id")
);
--> statement-breakpoint
ALTER TABLE "switched_off_sources" ADD CONSTRAINT "switched_off_sources_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;