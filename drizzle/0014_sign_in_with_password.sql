ALTER TABLE "people" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "photo" uuid;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_username_unique" UNIQUE("username");