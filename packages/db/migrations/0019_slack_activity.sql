CREATE TABLE "slack_activity" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"last_ts" text,
	"notice_ts" text,
	"notice_author_id" text,
	"notice_author_name" text,
	"notice_text" text,
	"summary" text,
	"summary_of_ts" text,
	"requester_slack_id" text,
	"requester_invited" boolean DEFAULT false NOT NULL,
	"requester_last_ts" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_seen" (
	"request_id" uuid NOT NULL,
	"email" text NOT NULL,
	"seen_ts" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "slack_seen_request_id_email_pk" PRIMARY KEY("request_id","email")
);
--> statement-breakpoint
ALTER TABLE "slack_activity" ADD CONSTRAINT "slack_activity_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slack_seen" ADD CONSTRAINT "slack_seen_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;