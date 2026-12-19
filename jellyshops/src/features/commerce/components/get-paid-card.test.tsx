import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { GetPaidCard } from "./get-paid-card";

it("explains what Stripe asks for and starts onboarding from one button", async () => {
  const onStart = vi.fn();
  const { container } = render(<GetPaidCard opening={false} onStart={onStart} />);
  expect(screen.getByRole("heading", { name: "Get paid by card" })).toBeTruthy();
  expect(screen.getByText(/about 5 minutes/)).toBeTruthy();
  for (const ask of [/Who you are/, /Where to pay you/, /What you sell/]) expect(screen.getByText(ask)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Connect Stripe" }));
  expect(onStart).toHaveBeenCalledOnce();
  expect((await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});

it("disables the button while Stripe opens", () => {
  render(<GetPaidCard opening onStart={() => {}} />);
  expect((screen.getByRole("button", { name: "Opening Stripe…" }) as HTMLButtonElement).disabled).toBe(true);
});
