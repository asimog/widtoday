CREATE TABLE "plan_looks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"sealed" text NOT NULL,
	"made_by" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_looks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "plan_records" ADD COLUMN "only_me" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_looks" ADD CONSTRAINT "plan_looks_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_looks" ADD CONSTRAINT "plan_looks_made_by_people_id_fk" FOREIGN KEY ("made_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_looks_person" ON "plan_looks" USING btree ("made_by");