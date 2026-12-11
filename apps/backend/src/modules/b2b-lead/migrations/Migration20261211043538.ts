import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211043538 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "b2b_lead" ("id" text not null, "name" text not null, "company_name" text null, "city" text null, "province" text null, "buyer_type" text not null default 'lainnya', "est_volume" text null, "whatsapp" text not null, "email" text null, "message" text null, "source_page" text null, "status" text not null default 'baru', "notes" text null, "consent_at" timestamptz null, "consent_text_version" text null, "price_list_token" text null, "token_expires_at" timestamptz null, "download_count" integer not null default 0, "utm_source" text null, "utm_medium" text null, "utm_campaign" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "b2b_lead_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_b2b_lead_deleted_at" ON "b2b_lead" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "b2b_lead" cascade;`);
  }

}
