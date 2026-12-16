import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { LaunchFunnel, typicalTime, type LaunchFunnelResult } from "./launch-funnel";

const body: LaunchFunnelResult["body"] = {
  days: 90, shops: 4, worstStep: { label: "Added their own first product", lost: 2 },
  steps: [
    { id: "created", label: "Shop created", shops: 4, share: 1, medianHours: 0 },
    { id: "design", label: "Chose a design", shops: 4, share: 1, medianHours: 0.2 },
    { id: "product", label: "Added their own first product", shops: 2, share: 0.5, medianHours: 30 },
    { id: "payments", label: "Connected payments", shops: 1, share: 0.25, medianHours: null },
  ],
};

describe("launch funnel", () => {
  it("shows each step with its share and typical time, and names the biggest drop", async () => {
    const { container } = render(<LaunchFunnel load={async () => ({ status: 200, body })} />);
    expect(await screen.findByRole("heading", { name: "Getting to a first sale" })).toBeInTheDocument();
    expect(screen.getByText(/The biggest drop is before “Added their own first product” \(2 fewer shops\)/)).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("30 hours")).toBeInTheDocument();
    expect(screen.getByText("No timing kept")).toBeInTheDocument();
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  });

  it("says so when there are no new shops, and shows a failure", async () => {
    const { unmount } = render(<LaunchFunnel load={async () => ({ status: 200, body: { days: 90, shops: 0, steps: [] } })} />);
    expect(await screen.findByText(/No shops were created in the last 90 days/)).toBeInTheDocument();
    unmount();
    render(<LaunchFunnel load={async () => ({ status: 500, body: { error: { message: "Nope" } } })} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
  });

  it("writes times in plain words", () => {
    expect([typicalTime(0.2), typicalTime(1), typicalTime(30), typicalTime(100), typicalTime(null)]).toEqual(["Under an hour", "1 hour", "30 hours", "4 days", "No timing kept"]);
  });
});
