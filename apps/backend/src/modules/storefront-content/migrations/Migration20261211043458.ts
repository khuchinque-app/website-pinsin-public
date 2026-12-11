import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211043458 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "content_page" add column if not exists "page_type" text not null default 'halaman', add column if not exists "excerpt" text null, add column if not exists "author_name" text null, add column if not exists "author_role" text null, add column if not exists "author_photo_url" text null, add column if not exists "og_image_url" text null, add column if not exists "canonical_url" text null, add column if not exists "published_at" timestamptz null, add column if not exists "related_handles" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "content_page" drop column if exists "page_type", drop column if exists "excerpt", drop column if exists "author_name", drop column if exists "author_role", drop column if exists "author_photo_url", drop column if exists "og_image_url", drop column if exists "canonical_url", drop column if exists "published_at", drop column if exists "related_handles";`);
  }

}
