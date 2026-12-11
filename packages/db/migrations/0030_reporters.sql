CREATE TABLE "reporters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"company" text,
	"created_by_email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public_links" ADD COLUMN "reporter_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "reporters_email_idx" ON "reporters" USING btree (lower("email"));--> statement-breakpoint
ALTER TABLE "public_links" ADD CONSTRAINT "public_links_reporter_id_reporters_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."reporters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "public_links_reporter_idx" ON "public_links" USING btree ("reporter_id");