import { useState, useSyncExternalStore } from "react";
import type { EditorViewport } from "../state/types";

function subscribe(notify: () => void) {
  window.addEventListener("resize", notify);
  return () => window.removeEventListener("resize", notify);
}

function screenDevice(): EditorViewport {
  return window.innerWidth < 768 ? "mobile" : window.innerWidth < 1024 ? "tablet" : "desktop";
}

// Follow the screen until the merchant chooses a preview device in the toolbar.
export function useEditorViewport() {
  const automatic = useSyncExternalStore(subscribe, screenDevice, (): EditorViewport => "desktop");
  const [choice, setChoice] = useState<EditorViewport>();
  return [choice ?? automatic, setChoice] as const;
}
