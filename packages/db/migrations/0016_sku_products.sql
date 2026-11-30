CREATE TABLE "sku_products" (
	"brand" text NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"thumbnail_url" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sku_products_brand_sku_pk" PRIMARY KEY("brand","sku")
);
--> statement-breakpoint
CREATE INDEX "sku_products_sku_idx" ON "sku_products" USING btree ("sku");