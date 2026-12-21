import { describe, expect, it } from "vitest";
import type { LaunchStatus } from "@/features/launch/api";
import { buildSetupSteps, nextStep, type SetupStepId } from "./setup-steps";

const launch = (done: Record<string, boolean>, state: LaunchStatus["state"] = "setting-up"): LaunchStatus => ({
  state, launchedAt: null, ready: false,
  checks: ["samples", "plan", "payments", "products", "policies", "business", "shipping"].map((id) => ({ id: id as LaunchStatus["checks"][number]["id"], done: done[id] ?? false, label: id, why: id, href: "/", action: id, blocking: false })),
});

describe("guided setup order", () => {
  it("starts with the design, then a product, then who you are, payments, plan and Go live", () => {
    const steps = buildSetupSteps({ design: false }, launch({ plan: true }));
    expect(steps.map((step) => step.id)).toEqual(["design", "product", "payments", "about", "plan", "launch"]);
    expect(nextStep(steps, new Set()).id).toBe("design");
    expect(steps.find((step) => step.id === "plan")?.doneNote).toMatch(/free trial/);
  });

  it("moves on as steps are done or skipped, then offers Go live", () => {
    const steps = buildSetupSteps({ design: true, business: true, policies: false }, launch({ products: true, plan: true, payments: true }));
    expect(nextStep(steps, new Set()).id).toBe("about");
    expect(steps.find((step) => step.id === "about")?.href).toBe("/admin/settings/preferences/policies");
    expect(nextStep(steps, new Set<SetupStepId>(["about"])).id).toBe("launch");
    const onlySkipped = buildSetupSteps({ design: false }, launch({ products: true, plan: true, payments: true, business: true, policies: true }));
    expect(nextStep(onlySkipped, new Set<SetupStepId>(["design"])).id).toBe("launch");
    expect(nextStep(onlySkipped, new Set()).id).toBe("design");
  });

  it("resumes a draft and stops recommending it once a real product is on sale", () => {
    const setup = { draftProductId: "draft one", design: true };
    expect(nextStep(buildSetupSteps(setup, launch({})), new Set())).toMatchObject({
      id: "product", href: "/admin/products/draft%20one", done: false,
    });
    expect(buildSetupSteps(setup, launch({ products: true }))[1]).toMatchObject({ href: "/admin/products", done: true });
  });

  it("counts real products from the launch checks, not samples", () => {
    expect(buildSetupSteps({ products: true }, launch({ products: false }))[1].done).toBe(false);
  });
});
