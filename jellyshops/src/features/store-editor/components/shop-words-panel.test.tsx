import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import type { StoreWords } from "@jelly/storefront-schema";
import { ClickedWordCard, ShopWordsPanel } from "./shop-words-panel";

function Panel({ start, language = null, onSaved }: { start?: unknown; language?: string | null; onSaved?: (words: StoreWords) => void }) {
  const [words, setWords] = useState<unknown>(start);
  return <ShopWordsPanel words={words} language={language} languageName="French" onChange={(next) => { setWords(next); onSaved?.(next); }} />;
}

it("finds a word by its usual text and changes, then resets it", async () => {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  render(<Panel onSaved={onSaved} />);
  await user.type(screen.getByRole("searchbox", { name: "Search shop words" }), "add to cart");
  const field = screen.getByRole("textbox", { name: /^Add to cart/ });
  expect(field).toHaveAttribute("placeholder", "Add to cart");
  await user.type(field, "Buy");
  expect(onSaved).toHaveBeenLastCalledWith({ main: { "product.addToCart": "Buy" } });
  await user.click(screen.getByRole("button", { name: "Use the usual text: Add to cart" }));
  expect(onSaved).toHaveBeenLastCalledWith({});
});

it("finds a word by the shop's own text, and says when nothing matches", async () => {
  const user = userEvent.setup();
  render(<Panel start={{ main: { "cart.title": "My basket" } }} />);
  expect(screen.getByText("Bag", { selector: "summary" })).toHaveTextContent("Bag · 1 changed");
  await user.type(screen.getByRole("searchbox"), "my basket");
  expect(screen.getByRole("textbox", { name: /^Your bag/ })).toHaveValue("My basket");
  await user.clear(screen.getByRole("searchbox"));
  await user.type(screen.getByRole("searchbox"), "zzz");
  expect(screen.getByRole("status")).toHaveTextContent("No shop words match");
});

it("changes only the language being edited", async () => {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  render(<Panel start={{ main: { "cart.title": "Basket" } }} language="fr" onSaved={onSaved} />);
  expect(screen.getByText(/, in French/)).toBeInTheDocument();
  await user.type(screen.getByRole("searchbox"), "cart.title{Backspace>10/}Basket");
  await user.clear(screen.getByRole("searchbox"));
  await user.type(screen.getByRole("searchbox"), "Votre panier");
  const field = screen.getAllByRole("textbox")[0];
  expect(field).toHaveValue("");
  await user.type(field, "X");
  expect(onSaved.mock.calls.at(-1)![0]).toMatchObject({ main: { "cart.title": "Basket" }, fr: expect.anything() });
});

it("explains a missing detail and has no accessibility problems", async () => {
  const user = userEvent.setup();
  const showAll = vi.fn();
  const { container } = render(<><ClickedWordCard keys={["product.onlyLeft", "search.button"]} words={{ main: { "product.onlyLeft": "Nearly gone" } }} language={null} onChange={() => {}} onShowAll={showAll} /><Panel /></>);
  const card = screen.getByRole("region", { name: "Text you clicked" });
  expect(within(card).getByRole("textbox", { name: /^Only \{count\} left/ })).toHaveAccessibleDescription(/Add \{count\} to show that detail/);
  // Two possible words: each says which part of the shop it is in.
  expect(within(card).getByText(/· Search/)).toBeInTheDocument();
  await user.click(within(card).getByRole("button", { name: "All shop words" }));
  expect(showAll).toHaveBeenCalled();
  const result = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false }, "heading-order": { enabled: false } } });
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});
