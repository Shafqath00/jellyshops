import type { LaunchCheck } from "@/features/launch/api";

/** One thing a store should have before shoppers see it. The list itself comes from the server (`GET /launch/checks`). */
export type LaunchItem = LaunchCheck;

/** True when anything on the list is still to do. */
export function launchItemsMissing(items: LaunchItem[]): boolean {
  return items.some((item) => !item.done);
}
