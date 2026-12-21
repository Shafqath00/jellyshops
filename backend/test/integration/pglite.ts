import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

const migrationDirectory = new URL("../../sql/migrations/", import.meta.url);
const schemaMigrations = [
  "20260903164628_init.sql",
  "20260905090000_tenant_storefront.sql",
  "20260913200000_add_media_metadata.sql",
  "20260913210000_add_canonical_catalog.sql",
  "20260914000000_add_storefront_workspace.sql",
  "20260914010000_compile_storefront_publications.sql",
  "20260919130000_add_theme_configuration_version.sql",
  "20260919131000_fix_theme_version_constraint.sql",
  "20260920110000_add_product_configuration_metadata.sql",
  "20260922000000_v4_publication_activation.sql",
  "20260923090000_add_not_found_template.sql",
  "20260923100000_add_starter_pack_provenance.sql",
  "20261025000000_product_media_assignments.sql",
  "20261025010000_media_content_hash.sql",
  "20261028000000_variant_cost_unit_pricing.sql",
  "20261028010000_product_description_document.sql",
  "20261028020000_inventory_barcode_low_stock_history.sql",
  "20261028040000_variant_shipping_details.sql",
  "20261028050000_variant_sellable_and_photo.sql",
  "20261029000000_product_seo_fields.sql",
  "20261102000000_storefront_access.sql",
  "20261102010000_theme_library.sql",
  "20261103000000_theme_packages.sql",
  "20261103010000_theme_semver.sql",
  "20261105000000_developer_tokens.sql",
  "20261105010000_theme_upgrades.sql",
  "20261108010000_product_reviews.sql",
  "20261108020000_product_personalisation.sql",
  "20261108030000_back_in_stock.sql",
  "20261110000000_product_quantity_rules.sql",
  "20261112000000_layout_revisions.sql",
  "20261113000000_product_imports.sql",
  "20261117000000_section_groups.sql",
  "20261122000000_media_variants.sql",
  "20261122020000_store_activity.sql",
  "20261122030000_reserved_slugs.sql",
  "20261122040000_store_slug_history.sql",
  "20261122050000_platform_admins.sql",
  "20261122060000_platform_admin_read_only.sql",
  "20261123000000_store_billing.sql",
  "20261123010000_reserved_slugs_more.sql",
  "20261125000000_billing_grace_reminders.sql",
  "20261125010000_trial_claims.sql",
  "20261126000000_content_management.sql",
  "20261126010000_store_preferences.sql",
  "20261216000000_sample_content.sql",
  "20261216010000_store_brand_kit.sql",
  "20261217000000_store_launch_state.sql",
  "20261220000000_manual_payments.sql",
  "20261221000000_storefront_designs.sql",
] as const;

export type IntegrationDatabase = PGlite;

export async function createPGliteDatabase(): Promise<IntegrationDatabase> {
  const database = new PGlite();

  for (const migration of schemaMigrations) {
    await database.exec(await readFile(new URL(migration, migrationDirectory), "utf8"));
  }

  return database;
}

export async function seedStore(database: IntegrationDatabase, id: string, slug: string): Promise<void> {
  await database.query(
    `INSERT INTO "Store" ("id", "name", "slug", "currency", "country", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
    [id, id, slug, "USD", "US"],
  );
}
