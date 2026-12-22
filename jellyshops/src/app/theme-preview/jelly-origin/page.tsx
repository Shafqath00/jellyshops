import { jellyOriginPreview } from "@/features/theme-preview/configs";
import { ThemePreviewPage } from "@/features/theme-preview/theme-preview-page";

/** Jelly Origin style guide and template previews. */
export default function OriginPreviewPage() {
  return <ThemePreviewPage config={jellyOriginPreview} />;
}
