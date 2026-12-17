CREATE TABLE "recaps" (
	"story_id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recaps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "storybook" (
	"thing_id" uuid PRIMARY KEY NOT NULL,
	"offered_by" uuid NOT NULL,
	"answer" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "storybook" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "starts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"page" text NOT NULL,
	"modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "starts_one" UNIQUE("person_id","page")
);
--> statement-breakpoint
ALTER TABLE "starts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recaps" ADD CONSTRAINT "recaps_story_id_things_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."things"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recaps" ADD CONSTRAINT "recaps_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storybook" ADD CONSTRAINT "storybook_thing_id_things_id_fk" FOREIGN KEY ("thing_id") REFERENCES "public"."things"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storybook" ADD CONSTRAINT "storybook_offered_by_people_id_fk" FOREIGN KEY ("offered_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starts" ADD CONSTRAINT "starts_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recaps_household" ON "recaps" USING btree ("household_id","at");