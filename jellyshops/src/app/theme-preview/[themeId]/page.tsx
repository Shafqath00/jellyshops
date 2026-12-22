import { notFound } from "next/navigation";
import { previewConfigForPath } from "@/features/theme-preview/preset-previews";
import { ThemePreviewPage } from "@/features/theme-preview/theme-preview-page";

/** Style guide and template previews of a generated theme (one built on Jelly Minimal or Jelly Avenue) or of a theme's preset (jelly-origin-home). */
export default async function GeneratedThemePreviewPage({ params }: { params: Promise<{ themeId: string }> }) {
  const { themeId } = await params;
  const config = previewConfigForPath(themeId);
  if (!config) notFound();
  return <ThemePreviewPage config={config} />;
}
