import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261209064325 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "media_asset" add column if not exists "category" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "media_asset" drop column if exists "category";`);
  }

}
