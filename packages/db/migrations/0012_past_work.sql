CREATE TABLE "past_work" (
	"monday_item_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"brand_code" text,
	"brand_label" text,
	"category" text,
	"work_type" text,
	"group_title" text,
	"status_label" text,
	"final_deadline" date,
	"monday_created_at" timestamp with time zone,
	"deliverable_url" text,
	"drive_url" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "past_work_type_idx" ON "past_work" USING btree ("work_type","brand_code");