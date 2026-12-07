CREATE TABLE "slack_digests" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"last_ts" text,
	"summary" text,
	"open" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recent" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"summarized_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "slack_digests" ADD CONSTRAINT "slack_digests_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;