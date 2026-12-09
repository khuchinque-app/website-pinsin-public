import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261207051515 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "payment_instruction" ("id" text not null, "bank_name" text null, "bank_account_number" text null, "bank_account_holder" text null, "qris_image_url" text null, "whatsapp_number" text not null default '6282115158383', "unique_code_enabled" boolean not null default true, "payment_deadline_hours" integer not null default 24, "instructions_id" text null, "instructions_en" text null, "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "payment_instruction_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_payment_instruction_deleted_at" ON "payment_instruction" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "payment_instruction" cascade;`);
  }

}
