CREATE TABLE "page_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module_id" uuid NOT NULL,
	"page_of" uuid NOT NULL,
	"by" uuid NOT NULL,
	"can" text NOT NULL,
	"answer" text,
	"answered_by" uuid,
	"note" text,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "page_offers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "page_offers" ADD CONSTRAINT "page_offers_module_id_programs_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_offers" ADD CONSTRAINT "page_offers_page_of_people_id_fk" FOREIGN KEY ("page_of") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_offers" ADD CONSTRAINT "page_offers_by_people_id_fk" FOREIGN KEY ("by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_offers" ADD CONSTRAINT "page_offers_answered_by_people_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "page_offers_waiting" ON "page_offers" USING btree ("module_id","page_of") WHERE answer is null;--> statement-breakpoint
CREATE INDEX "page_offers_page" ON "page_offers" USING btree ("page_of");--> statement-breakpoint
CREATE INDEX "page_offers_by" ON "page_offers" USING btree ("by");