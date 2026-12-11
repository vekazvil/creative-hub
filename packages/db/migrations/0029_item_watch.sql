ALTER TABLE "team_statuses" ADD COLUMN "watch" jsonb;--> statement-breakpoint
ALTER TABLE "team_statuses" ADD COLUMN "closed_at" timestamp with time zone;