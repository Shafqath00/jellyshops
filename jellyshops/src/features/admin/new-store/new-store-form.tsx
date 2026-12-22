"use client";

import { LoadingMascot } from "@/features/mascot/mascot-loader";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { checkStoreAddress } from "@jelly/storefront-schema";
import { Banner, Button, Card } from "@/components/admin";
import { markets, type SetupMarket } from "@/features/auth/api/onboarding-api";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { loadNewStoreTerms, type NewStoreTerms } from "@/features/auth/api/merchant-api";
import { toShopAdmin } from "@/features/admin/admin-paths";
import { storeAddressLabel, storeAddressPrefix } from "@/lib/store-address-label";
import { CountryPicker } from "./country-picker";
import { CreateStoreError, DEFAULT_STORE_DESIGN, addressAlternatives, createStore, isAddressFree, slugFromName } from "./new-store-api";
import "./new-store-flow.css";

type AddressState = "idle" | "invalid" | "checking" | "free" | "taken" | "error";
type Step = 0 | 1 | 2;
const STEP_NAMES = ["Store name", "Web address", "Country"] as const;

/** Remembers answers for the whole visit, so going back and forth never asks the server twice for the same address. */
function useAddressCheck(slug: string) {
  const { getAccessToken } = useAuth();
  const known = useRef(new Map<string, boolean>());
  const [checked, setChecked] = useState<{ slug: string; state: AddressState }>({ slug: "", state: "idle" });
  const format = checkStoreAddress(slug);

  const ask = useCallback(async (candidate: string, signal?: AbortSignal) => {
    const cached = known.current.get(candidate);
    if (cached !== undefined) return cached;
    const free = await isAddressFree(authApiOrigin(), await getAccessToken(), candidate, signal);
    known.current.set(candidate, free);
    return free;
  }, [getAccessToken]);

  useEffect(() => {
    if (!slug || !format.ok) return;
    const cached = known.current.get(slug);
    if (cached !== undefined) { setChecked({ slug, state: cached ? "free" : "taken" }); return; }
    const controller = new AbortController();
    // Typing pauses for a moment before asking; each new keystroke cancels the earlier question.
    const timer = window.setTimeout(() => {
      setChecked({ slug, state: "checking" });
      ask(slug, controller.signal)
        .then((free) => { if (!controller.signal.aborted) setChecked({ slug, state: free ? "free" : "taken" }); })
        .catch(() => { if (!controller.signal.aborted) setChecked({ slug, state: "error" }); });
    }, 350);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [ask, slug, format.ok]);

  const markTaken = useCallback((candidate: string) => { known.current.set(candidate, false); setChecked({ slug: candidate, state: "taken" }); }, []);
  const state: AddressState = !slug ? "idle" : !format.ok ? "invalid" : checked.slug === slug ? checked.state : "checking";
  return { state, problem: format.ok ? null : format.message, ask, markTaken };
}

/** Up to three free addresses close to a taken one. */
function useSuggestions(slug: string, country: SetupMarket, taken: boolean, ask: (candidate: string, signal?: AbortSignal) => Promise<boolean>) {
  const [found, setFound] = useState<{ slug: string; list: string[] }>({ slug: "", list: [] });
  useEffect(() => {
    if (!taken) return;
    const controller = new AbortController();
    const candidates = addressAlternatives(slug, country).slice(0, 6);
    void Promise.all(candidates.map((candidate) => ask(candidate, controller.signal).then((free) => free ? candidate : null, () => null)))
      .then((results) => { if (!controller.signal.aborted) setFound({ slug, list: results.filter((item): item is string => Boolean(item)).slice(0, 3) }); });
    return () => controller.abort();
  }, [ask, country, slug, taken]);
  return taken && found.slug === slug ? found.list : [];
}

/**
 * "Create new store": a focused, full-screen flow (no admin sidebar) that asks one thing at a time: the name, the web
 * address (checked while typing, with free alternatives when taken) and where the business is based (which sets the
 * currency). The design is never asked: every new store starts with Jelly Minimal and is changed later in Online Store.
 * Enter continues, Escape goes back a step (or leaves from the first one).
 */
export function NewStoreForm() {
  const router = useRouter();
  const { getAccessToken, refreshMerchant, setActiveStoreId, activeStore } = useAuth();
  const startCountry: SetupMarket = activeStore && activeStore.country in markets ? activeStore.country as SetupMarket : "GB";
  const [step, setStep] = useState<Step>(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [country, setCountry] = useState<SetupMarket>(startCountry);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [addressShown, setAddressShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [terms, setTerms] = useState<NewStoreTerms | null>(null);
  const atLimit = Boolean(terms && terms.storeCount >= terms.storeLimit);
  const address = useAddressCheck(slug);
  const suggestions = useSuggestions(slug, country, address.state === "taken" || (address.state === "invalid" && slug.length >= 2), address.ask);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void getAccessToken().then((token) => loadNewStoreTerms(authApiOrigin(), token, controller.signal))
      .then((next) => { if (!controller.signal.aborted) setTerms(next); })
      .catch(() => { /* the note falls back to general wording */ });
    return () => controller.abort();
  }, [getAccessToken]);

  // Each step puts the cursor in its field.
  useEffect(() => { field.current?.focus(); }, [step]);

  const leave = useCallback(() => { if (!busy) router.push("/admin"); }, [busy, router]);
  const go = useCallback((next: Step) => { setDirection(next > step ? "forward" : "back"); setStep(next); setError(null); }, [step]);
  const back = useCallback(() => { if (busy) return; if (step === 0) leave(); else go((step - 1) as Step); }, [busy, go, leave, step]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) back(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back]);

  function changeName(value: string) {
    setName(value); setNameProblem(null);
    if (!slugEdited) setSlug(slugFromName(value));
  }

  async function create() {
    setBusy(true); setError(null);
    try {
      const token = await getAccessToken();
      const { store } = await createStore(authApiOrigin(), token, { name, slug, country, design: DEFAULT_STORE_DESIGN });
      await refreshMerchant();
      setActiveStoreId(store.id);
      router.push(toShopAdmin(store.slug, "/admin?welcome=1"));
    } catch (failure) {
      setBusy(false);
      // Someone took the address after it was checked: back to that step, with alternatives.
      if (failure instanceof CreateStoreError && failure.code === "STORE_SLUG_TAKEN") { address.markTaken(slug); setAddressShown(true); go(1); return; }
      setError(failure instanceof Error ? failure.message : "Could not create the store. Try again.");
    }
  }

  function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (step === 0) {
      if (!name.trim()) { setNameProblem("Enter a name for your store."); return; }
      go(1);
    } else if (step === 1) {
      setAddressShown(true);
      if (address.state === "free" || address.state === "error") go(2);
    } else void create();
  }

  const prefix = storeAddressPrefix();
  const canContinue = step === 0 ? true : step === 1 ? address.state === "free" || address.state === "error" : !atLimit;
  return <div className="nsf" data-direction={direction}>
    <header className="nsf-top">
      <button type="button" className="nsf-icon-button" onClick={leave} aria-label="Close and go back to your admin" disabled={busy}><X size={20} aria-hidden="true" /></button>
      <span className="nsf-top-title">Create new store</span>
      <span className="nsf-top-count" aria-hidden="true">{step + 1} / 3</span>
    </header>
    <div className="nsf-progress" role="progressbar" aria-label="Progress" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of 3: ${STEP_NAMES[step]}`}>
      <span style={{ width: `${((step + 1) / 3) * 100}%` }} />
    </div>

    <main className="nsf-main">
      <form className="nsf-card" onSubmit={next} noValidate aria-busy={busy || undefined}>
        <div className="nsf-step" key={step}>
          <p className="nsf-eyebrow">Step {step + 1} of 3</p>
          {step === 0 && <Question id="nsf-name" title="What's your store called?" help="Shoppers see this at the top of your store and on their receipts. You can change it later.">
            <input ref={field} id="nsf-name" className="nsf-input" value={name} maxLength={120} autoComplete="organization" placeholder="e.g. Willow & Thread"
              aria-invalid={Boolean(nameProblem) || undefined} aria-describedby={nameProblem ? "nsf-name-problem" : "nsf-name-help"} onChange={(event) => changeName(event.target.value)} />
            {nameProblem && <p id="nsf-name-problem" className="nsf-status is-bad" role="alert"><XCircle size={16} aria-hidden="true" />{nameProblem}</p>}
          </Question>}

          {step === 1 && <Question id="nsf-slug" title="Choose your web address" help="This is where shoppers find your store. Lowercase letters, numbers and hyphens.">
            <div className="nsf-address" data-state={address.state}>
              {prefix.before && <span className="nsf-address-affix" aria-hidden="true">{prefix.before}</span>}
              <input ref={field} id="nsf-slug" className="nsf-input nsf-address-input" value={slug} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                aria-invalid={address.state === "invalid" || address.state === "taken" || undefined} aria-describedby="nsf-slug-status nsf-slug-help"
                onChange={(event) => { setSlugEdited(true); setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-")); }} />
              {prefix.after && <span className="nsf-address-affix" aria-hidden="true">{prefix.after}</span>}
            </div>
            <AddressStatus state={address.state} problem={address.problem} slug={slug} shown={addressShown} />
            {suggestions.length > 0 && <div className="nsf-suggestions">
              <p>Try one of these instead:</p>
              <ul>{suggestions.map((item) => <li key={item}><button type="button" className="nsf-chip" onClick={() => { setSlugEdited(true); setSlug(item); field.current?.focus(); }}>
                <Check size={14} aria-hidden="true" />{item}</button></li>)}</ul>
            </div>}
          </Question>}

          {step === 2 && <Question id="nsf-country" title="Where is your business based?" help="We use this for your currency, taxes and the address format at checkout.">
            <CountryPicker id="nsf-country" value={country} onChange={setCountry} />
            <p className="nsf-currency" id="nsf-country-currency"><strong>Prices will be in {markets[country].currency}.</strong> This can&rsquo;t be changed later.</p>
            <PricingLine terms={terms} />
            {atLimit && terms && <Banner tone="warning" title="You have reached the store limit">You have {terms.storeCount} stores, the most one account can have. Contact us if you need more.</Banner>}
          </Question>}

          {error && <Banner tone="critical" title="The store was not created">{error}</Banner>}
        </div>

        <div className="nsf-actions">
          {step > 0 ? <Button variant="quiet" onClick={back} disabled={busy} icon={<ArrowLeft size={16} aria-hidden="true" />}>Back</Button> : <span />}
          <Button type="submit" variant="primary" size="large" loading={busy} loadingLabel={`Creating ${name.trim() || "your store"}…`}
            aria-disabled={!canContinue || undefined} className={canContinue ? "" : "is-waiting"}>
            {step === 2 ? "Create store" : "Continue"}
          </Button>
        </div>
        <p className="nsf-keys" aria-hidden="true"><kbd>Enter</kbd> to continue · <kbd>Esc</kbd> to go back</p>
      </form>
      {busy && <p className="sr-only" role="status">Creating your store. This takes a few seconds.</p>}
      {busy && <LoadingMascot label={"Creating " + (name.trim() || "your store")} size="screen" />}
    </main>
  </div>;
}

function Question({ id, title, help, children }: { id: string; title: string; help: string; children: ReactNode }) {
  return <div className="nsf-question">
    <h1><label id={`${id}-label`} htmlFor={id}>{title}</label></h1>
    <p id={`${id}-help`} className="nsf-help">{help}</p>
    {children}
  </div>;
}

function AddressStatus({ state, problem, slug, shown }: { state: AddressState; problem: string | null; slug: string; shown: boolean }) {
  const label = storeAddressLabel(slug);
  const body = {
    idle: shown ? { tone: "bad", icon: <XCircle size={16} aria-hidden="true" />, text: "Enter a web address." } : null,
    invalid: { tone: "bad", icon: <XCircle size={16} aria-hidden="true" />, text: problem ?? "This address can't be used." },
    checking: { tone: "busy", icon: <Loader2 size={16} aria-hidden="true" className="nsf-spin" />, text: "Checking…" },
    free: { tone: "good", icon: <CheckCircle2 size={16} aria-hidden="true" />, text: `Available: ${label}` },
    taken: { tone: "bad", icon: <XCircle size={16} aria-hidden="true" />, text: `Taken: ${label} already belongs to another store.` },
    error: { tone: "warn", icon: <XCircle size={16} aria-hidden="true" />, text: "We couldn't check it just now. You can carry on; we check again when the store is created." },
  }[state];
  return <p id="nsf-slug-status" className={`nsf-status ${body ? `is-${body.tone}` : ""}`} role="status" aria-live="polite">{body && <>{body.icon}<span>{body.text}</span></>}</p>;
}

function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
}

/** One short line on what the store will cost, under the country question. */
function PricingLine({ terms }: { terms: NewStoreTerms | null }) {
  if (!terms) return null;
  const month = money(terms.prices.monthMinor, terms.prices.currency);
  return <p className="nsf-pricing">{terms.trialAvailable
    ? <>Free for {terms.trialDays} days, no card needed. Then {month} a month.</>
    : <>You&rsquo;ve used your free trial, so this store is {month} a month from the start. You can set it up first and choose a plan later.</>}</p>;
}

/** What the new store will cost: every store is priced on its own; the free trial is once per person. */
export function PricingNote({ terms }: { terms: NewStoreTerms | null }) {
  if (!terms) return <Card title="Pricing"><p className="jk-muted">Each store has its own plan. There is no free plan.</p></Card>;
  const month = money(terms.prices.monthMinor, terms.prices.currency);
  const year = money(terms.prices.yearMinor, terms.prices.currency);
  return <Card title="Pricing">
    <div className="jk-stack-sm">
      <p><strong>{month} a month</strong> for this store, or {year} a year. There is no free plan.</p>
      {terms.trialAvailable
        ? <p>It starts with a <strong>{terms.trialDays}-day free trial</strong>, no card needed. Choose a plan before the trial ends to keep the store open.</p>
        : <p>You have already used your free trial, so this store needs a plan from the start. You can set it up and add products straight away; choose a plan in Settings, Plan and billing.</p>}
    </div>
  </Card>;
}
