import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261207063909 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "announcement" ("id" text not null, "text" text not null, "icon" text null, "rank" integer not null default 0, "is_active" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "announcement_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_announcement_deleted_at" ON "announcement" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "hero_slide" ("id" text not null, "title" text not null, "subtitle" text null, "eyebrow" text null, "badge" text null, "image_url" text null, "cta_label" text null, "cta_url" text null, "rank" integer not null default 0, "is_active" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "hero_slide_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_hero_slide_deleted_at" ON "hero_slide" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "storefront_setting" ("id" text not null, "promo_title" text null, "promo_text" text null, "promo_cta_label" text null, "promo_cta_url" text null, "promo_image_url" text null, "footer_note" text null, "trust_items" jsonb null, "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "storefront_setting_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_storefront_setting_deleted_at" ON "storefront_setting" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "announcement" cascade;`);

    this.addSql(`drop table if exists "hero_slide" cascade;`);

    this.addSql(`drop table if exists "storefront_setting" cascade;`);
  }

}
