ALTER TABLE "conversations" ADD COLUMN "about_id" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "reply" jsonb;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_about_id_things_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."things"("id") ON DELETE no action ON UPDATE no action;