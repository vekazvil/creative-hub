ALTER TABLE "team_statuses" ADD COLUMN "time_tracked_seconds" integer;--> statement-breakpoint
ALTER TABLE "team_statuses" ADD COLUMN "time_running" boolean DEFAULT false NOT NULL;