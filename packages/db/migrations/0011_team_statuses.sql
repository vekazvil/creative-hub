CREATE TABLE "team_statuses" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"monday_item_id" text NOT NULL,
	"phase" text NOT NULL,
	"group_title" text,
	"status_label" text,
	"people" text[] DEFAULT '{}' NOT NULL,
	"final_deadline" date,
	"draft_due" date,
	"last_comment" jsonb,
	"comment_summary" text,
	"summary_of_comment_id" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_statuses" ADD CONSTRAINT "team_statuses_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;