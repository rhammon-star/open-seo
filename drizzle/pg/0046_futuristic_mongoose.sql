CREATE TABLE "audit_page_links" (
	"audit_id" text NOT NULL,
	"source_page_id" text NOT NULL,
	"target_url" text NOT NULL,
	"anchor" text,
	CONSTRAINT "audit_page_links_source_page_id_target_url_pk" PRIMARY KEY("source_page_id","target_url")
);
--> statement-breakpoint
ALTER TABLE "audit_page_links" ADD CONSTRAINT "audit_page_links_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_page_links" ADD CONSTRAINT "audit_page_links_source_page_id_audit_pages_id_fk" FOREIGN KEY ("source_page_id") REFERENCES "public"."audit_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_page_links_audit_target_idx" ON "audit_page_links" USING btree ("audit_id","target_url");