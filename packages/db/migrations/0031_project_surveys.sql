CREATE TABLE "project_surveys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"token" text NOT NULL,
	"recipient_email" text NOT NULL,
	"sent_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"delivered" integer,
	"ease" integer,
	"improve" text,
	"monday_posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_surveys_requestId_unique" UNIQUE("request_id"),
	CONSTRAINT "project_surveys_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "project_surveys" ADD CONSTRAINT "project_surveys_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_surveys_sent_idx" ON "project_surveys" USING btree ("sent_at");