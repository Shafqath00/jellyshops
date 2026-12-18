"use client";

import { useEffect } from "react";
import { useAdminRouter } from "@/features/admin/admin-routing";

/** The old "Make it yours" questions are gone: the design is customised in the editor. Old links land there. */
export default function MakeItYoursPage() {
  const router = useAdminRouter();
  useEffect(() => { router.replace("/admin/online-store/editor"); }, [router]);
  return null;
}
