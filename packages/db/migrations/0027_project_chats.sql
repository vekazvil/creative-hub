CREATE TABLE "board_tasks" (
	"monday_item_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"task" jsonb NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chats" ADD COLUMN "kind" text DEFAULT 'intake' NOT NULL;--> statement-breakpoint
ALTER TABLE "chats" ADD COLUMN "monday_item_id" text;--> statement-breakpoint
ALTER TABLE "chats" ADD COLUMN "project_name" text;--> statement-breakpoint
CREATE INDEX "board_tasks_open_idx" ON "board_tasks" USING btree ("open");--> statement-breakpoint
CREATE INDEX "chats_owner_item_idx" ON "chats" USING btree ("owner_email","monday_item_id");