"use client";

import { MascotLoader } from "@/features/mascot/mascot-loader";
import { useEffect } from "react";
import { useAdminRouter } from "@/features/admin/admin-routing";

/** Site preferences live in Settings > Store; old links and bookmarks land there. */
export default function OldPreferencesPage() {
  const router = useAdminRouter();
  useEffect(() => { router.replace("/admin/settings/preferences"); }, [router]);
  return <MascotLoader label="Opening Site preferences" className="py-24" />;
}
