import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261211043526 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "business_profile" ("id" text not null, "legal_name" text null, "brand_name" text null, "alternate_names" jsonb null, "founding_year" integer null, "short_description" text null, "street_address" text null, "district" text null, "city" text null, "province" text null, "postal_code" text null, "country_code" text not null default 'ID', "phone" text null, "whatsapp" text null, "email" text null, "opening_hours" text null, "google_business_url" text null, "social_urls" jsonb null, "gsc_verification" text null, "og_image_url" text null, "logo_url" text null, "halal_no" text null, "halal_issuer" text null, "halal_expiry" text null, "pirt_no" text null, "bpom_no" text null, "contact_person_name" text null, "contact_person_role" text null, "contact_person_photo_url" text null, "price_list_url" text null, "price_list_version" text null, "claim_tangan_pertama" boolean not null default false, "claim_manufaktur" boolean not null default false, "claim_maklon" boolean not null default false, "claim_pengiriman_nasional" boolean not null default false, "claim_stok_musiman" boolean not null default false, "feature_maklon_page" boolean not null default false, "feature_kapasitas_page" boolean not null default false, "indexing_enabled" boolean not null default false, "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "business_profile_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_business_profile_deleted_at" ON "business_profile" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "business_profile" cascade;`);
  }

}
