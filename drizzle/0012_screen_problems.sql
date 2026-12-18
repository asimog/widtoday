CREATE TABLE "screen_problems" (
	"program_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"code" text NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screen_problems_program_id_version_code_pk" PRIMARY KEY("program_id","version","code")
);
--> statement-breakpoint
ALTER TABLE "screen_problems" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "screen_problems" ADD CONSTRAINT "screen_problems_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;