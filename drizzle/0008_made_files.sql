CREATE TABLE "made_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"thing_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"hash" text NOT NULL,
	"state" text DEFAULT 'making' NOT NULL,
	"type" text,
	"dollars" double precision NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "made_files_one" UNIQUE("thing_id","kind","hash")
);
--> statement-breakpoint
ALTER TABLE "made_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "made_files" ADD CONSTRAINT "made_files_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "made_files" ADD CONSTRAINT "made_files_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "made_files" ADD CONSTRAINT "made_files_thing_id_things_id_fk" FOREIGN KEY ("thing_id") REFERENCES "public"."things"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "made_files_month" ON "made_files" USING btree ("household_id","kind","at");