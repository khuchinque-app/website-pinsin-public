import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261208080051 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "content_page" drop constraint if exists "content_page_slug_unique";`);
    this.addSql(`create table if not exists "content_page" ("id" text not null, "slug" text not null, "title" text not null, "body_html" text not null default '', "meta_title" text null, "meta_description" text null, "is_published" boolean not null default false, "rank" integer not null default 0, "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "content_page_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_content_page_slug_unique" ON "content_page" ("slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_content_page_deleted_at" ON "content_page" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "media_asset" ("id" text not null, "url" text not null, "file_key" text null, "filename" text null, "alt_text" text null, "mime_type" text null, "size_bytes" integer null, "created_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "media_asset_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_media_asset_deleted_at" ON "media_asset" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "menu_item" ("id" text not null, "label" text not null, "url" text not null, "location" text not null default 'header', "group_label" text null, "rank" integer not null default 0, "is_active" boolean not null default true, "open_in_new_tab" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "menu_item_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_menu_item_deleted_at" ON "menu_item" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "theme_setting" ("id" text not null, "logo_url" text null, "favicon_url" text null, "primary_color" text not null default '#b3121b', "secondary_color" text not null default '#d4a017', "accent_color" text not null default '#0f5132', "bg_color" text not null default '#fffaf3', "text_color" text not null default '#241c17', "font_key" text not null default 'system', "button_style" text not null default 'rounded', "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "theme_setting_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_theme_setting_deleted_at" ON "theme_setting" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "storefront_setting" add column if not exists "is_closed" boolean not null default false, add column if not exists "closed_message" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "content_page" cascade;`);

    this.addSql(`drop table if exists "media_asset" cascade;`);

    this.addSql(`drop table if exists "menu_item" cascade;`);

    this.addSql(`drop table if exists "theme_setting" cascade;`);

    this.addSql(`alter table if exists "storefront_setting" drop column if exists "is_closed", drop column if exists "closed_message";`);
  }

}
