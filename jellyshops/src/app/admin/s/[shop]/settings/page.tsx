"use client";
import { useEffect } from "react";
import { SettingsSkeleton } from "@/components/admin/loading";
import { useAdminRouter } from "@/features/admin/admin-routing";
import { FIRST_SETTINGS_PAGE } from "@/features/admin/settings-frame";

/** Settings opens straight on its first page; the list beside it picks the others. */
export default function SettingsIndexPage() {
  const router = useAdminRouter();
  useEffect(() => { router.replace(FIRST_SETTINGS_PAGE); }, [router]);
  return <SettingsSkeleton groups={[6, 2]} label="Opening settings" />;
}
