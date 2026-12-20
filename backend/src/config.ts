import path from "node:path";
import "dotenv/config";
import { z } from "zod";

// Kept in step with the exact Stripe SDK pin.
// No preview or account-default version.
const STRIPE_API_VERSION = "2026-08-26.dahlia" as const;

/**
 * Backend-only credentials.
 * Never serialize AppConfig into an API response.
 */
export interface StripeServerConfig {
  secretKey: string;
  apiVersion: typeof STRIPE_API_VERSION;
  cardPaymentMethodConfigurationId?: string;
  accountsV2WebhookSecret: string;
  connectPaymentsWebhookSecret: string;
  schedulerSecret: string;
}

/**
 * Converts blank environment variables to undefined.
 *
 * This is useful for .env files containing:
 *
 * SUPABASE_URL=
 * SUPABASE_SECRET_KEY=
 *
 * Without this, z.string().url().optional() would reject an empty string.
 */
function emptyToUndefined(value: unknown): unknown {
  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return undefined;
  }

  return value;
}

function loadStripeConfig(
  environment: NodeJS.ProcessEnv,
  production: boolean,
): StripeServerConfig | undefined {
  const names = [
    "STRIPE_SECRET_KEY",
    "STRIPE_ACCOUNTS_V2_VERSION",
    "STRIPE_ACCOUNTS_V2_WEBHOOK_SECRET",
    "STRIPE_CONNECT_PAYMENTS_WEBHOOK_SECRET",
    "SCHEDULER_SECRET",
  ] as const;

  if (!names.some((name) => environment[name]?.trim())) {
    return undefined;
  }

  for (const name of names) {
    if (!environment[name]?.trim()) {
      throw new Error(
        `${name} is required when Stripe is configured or in production`,
      );
    }
  }

  const secretKey =
    environment.STRIPE_SECRET_KEY!.trim();

  if (
    !/^[sr]k_(test|live)_[A-Za-z0-9]+$/.test(
      secretKey,
    )
  ) {
    throw new Error(
      "STRIPE_SECRET_KEY must be a server API key",
    );
  }

  if (
    environment.STRIPE_ACCOUNTS_V2_VERSION !==
    STRIPE_API_VERSION
  ) {
    throw new Error(
      `STRIPE_ACCOUNTS_V2_VERSION must match the supported SDK version (${STRIPE_API_VERSION})`,
    );
  }

  const cardPaymentMethodConfigurationId =
    environment.STRIPE_CARD_PAYMENT_METHOD_CONFIGURATION_ID?.trim();

  if (production && !cardPaymentMethodConfigurationId) {
    throw new Error("STRIPE_CARD_PAYMENT_METHOD_CONFIGURATION_ID is required when Stripe is configured in production");
  }

  if (
    cardPaymentMethodConfigurationId && !/^pmc_[A-Za-z0-9]+$/.test(
      cardPaymentMethodConfigurationId,
    )
  ) {
    throw new Error(
      "STRIPE_CARD_PAYMENT_METHOD_CONFIGURATION_ID must identify a card-only payment method configuration",
    );
  }

  const accountsV2WebhookSecret =
    environment
      .STRIPE_ACCOUNTS_V2_WEBHOOK_SECRET!
      .trim();

  const connectPaymentsWebhookSecret =
    environment
      .STRIPE_CONNECT_PAYMENTS_WEBHOOK_SECRET!
      .trim();

  // In production the two webhook endpoints must have independent signing
  // secrets so a compromised endpoint cannot forge events for the other.
  // In development/test, `stripe listen` issues a single whsec_ for all
  // forwarded events, so sharing the secret is acceptable.
  if (
    production &&
    accountsV2WebhookSecret ===
    connectPaymentsWebhookSecret
  ) {
    throw new Error(
      "Stripe webhook signing secrets must be distinct",
    );
  }

  return {
    secretKey,
    apiVersion: STRIPE_API_VERSION,
    cardPaymentMethodConfigurationId,
    accountsV2WebhookSecret,
    connectPaymentsWebhookSecret,
    schedulerSecret:
      environment.SCHEDULER_SECRET!.trim(),
  };
}

const environmentSchema = z.object({
  NODE_ENV: z
    .enum([
      "development",
      "test",
      "production",
    ])
    .default("development"),

  PORT: z.coerce
    .number()
    .int()
    .positive()
    .default(3001),

  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000"),

  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false"),

  // Pause shops whose trial ended or payment stopped (docs/plans/2026-11-23-phase-4-billing-and-limits.md). Off until
  // shops can pay (Stripe Billing, step 4d): while off, billing state is recorded and shown but nothing is paused.
  BILLING_ENFORCED: z.preprocess(
    emptyToUndefined,
    z.enum(["true", "false"]).default("false"),
  ),

  AUTH_PROVIDER: z
    .enum([
      "development",
      "firebase",
      "supabase",
    ])
    .default("development"),

  /**
   * Storage provider used for uploaded media.
   *
   * local-files:
   *   Stores images under backend/uploads.
   *
   * gcs:
   *   Reserved for Google Cloud Storage.
   *
   * supabase:
   *   Stores images in Supabase Storage.
   *
   * r2:
   *   Stores images in Cloudflare R2 (R2_* settings). Reads fall back to Supabase Storage while files are being moved
   *   when SUPABASE_URL and SUPABASE_SECRET_KEY are set.
   */
  MEDIA_PROVIDER: z
    .enum([
      "local-files",
      "gcs",
      "supabase",
      "r2",
    ])
    .default("local-files"),

  DATA_DIRECTORY: z
    .string()
    .default(path.resolve(".data")),

  UPLOAD_DIRECTORY: z
    .string()
    .default(path.resolve("uploads")),

  MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * 1024 * 1024),

  DEMO_STORE_ID: z
    .string()
    .min(1)
    .default("store-sweet-bakes"),

  JELLY_FIREBASE_PROJECT_ID: z.preprocess(
    emptyToUndefined,
    z.string().optional(),
  ),

  GCS_BUCKET: z.preprocess(
    emptyToUndefined,
    z.string().optional(),
  ),

  GCS_PROJECT_ID: z.preprocess(
    emptyToUndefined,
    z.string().optional(),
  ),

  /**
   * Supabase Storage configuration.
   *
   * SUPABASE_URL:
   * https://<project-ref>.supabase.co
   *
   * SUPABASE_SECRET_KEY:
   * Server-side secret key only.
   * Never expose this to the frontend.
   *
   * SUPABASE_MEDIA_BUCKET:
   * Storage bucket containing Jellyshops media.
   */
  SUPABASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().optional(),
  ),

  SUPABASE_SECRET_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),

  SUPABASE_MEDIA_BUCKET: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default("media"),
  ),

  /**
   * Supabase Anon (public) key — safe to use server-side for auth token verification.
   * Required when AUTH_PROVIDER=supabase.
   */
  SUPABASE_ANON_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),

  /** Cloudflare R2 (MEDIA_PROVIDER=r2): account id, an R2 API token's key pair and the bucket name. */
  R2_ACCOUNT_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  R2_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  R2_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  R2_BUCKET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),

  /**
   * Public address of the photo bucket (e.g. https://img.jellycdn.net). When set, photos are linked straight to it and
   * the API's old photo address redirects there. Set it only once every file is in the bucket.
   */
  PEXELS_API_KEY: z.preprocess(emptyToUndefined, z.string().min(10).optional()),
  MEDIA_PUBLIC_BASE: z.preprocess(emptyToUndefined, z.string().url().refine((value) => value.startsWith("https://") || value.startsWith("http://localhost") || value.startsWith("http://127.0.0.1"), "MEDIA_PUBLIC_BASE must be an https address").optional()),
});

export interface AppConfig {
  port: number;

  nodeEnv:
    | "development"
    | "test"
    | "production";

  corsOrigins: string[];

  trustProxy: boolean;

  authProvider:
    | "development"
    | "firebase"
    | "supabase";

  mediaProvider:
    | "local-files"
    | "gcs"
    | "supabase"
    | "r2";

  dataDirectory: string;

  uploadDirectory: string;

  maxUploadBytes: number;

  demoStoreId: string;

  /** Firebase project used by the Firebase Admin auth provider. */
  firebaseProjectId?: string;

  /** Google Cloud Storage configuration (used when MEDIA_PROVIDER=gcs). */
  gcsBucket?: string;

  gcsProjectId?: string;

  /**
   * Supabase Storage configuration.
   * These values are backend-only.
   */
  supabaseUrl?: string;

  supabaseSecretKey?: string;

  supabaseAnonKey?: string;

  supabaseMediaBucket: string;

  /** Cloudflare R2 settings (MEDIA_PROVIDER=r2). */
  r2?: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

  /** Public address photos are served from, without a trailing slash; unset = served through the API. */
  mediaPublicBase?: string;
  /** Pexels key for the free photo picker; without it the picker says it is not set up. */
  pexelsApiKey?: string;

  /** Pause shops whose trial ended or payment stopped (BILLING_ENFORCED). */
  billingEnforced: boolean;

  /** Jellyshop's own subscription (Stripe Billing on the platform account), when STRIPE_BILLING_* are set. */
  billingStripe?: BillingStripeConfig;

  stripe?: StripeServerConfig;
}

export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env,
): AppConfig {
  const parsed =
    environmentSchema.parse(environment);

  if (parsed.NODE_ENV === "production" && parsed.CORS_ORIGINS.split(",").some((origin) => origin.trim() === "*")) {
    throw new Error("CORS_ORIGINS must list explicit origins in production");
  }

  /*
   * Authentication validation
   */
  if (
    parsed.NODE_ENV === "production" &&
    parsed.AUTH_PROVIDER === "development"
  ) {
    throw new Error(
      "AUTH_PROVIDER=development is not allowed in production",
    );
  }

  if (
    parsed.AUTH_PROVIDER === "firebase" &&
    !parsed.JELLY_FIREBASE_PROJECT_ID
  ) {
    throw new Error(
      "JELLY_FIREBASE_PROJECT_ID is required when AUTH_PROVIDER=firebase",
    );
  }

  if (parsed.NODE_ENV === "production") {
    if (!environment.CORS_ORIGINS?.trim()) throw new Error("CORS_ORIGINS is required in production");
    if (!environment.SUPABASE_RUNTIME_DATABASE_URL?.trim()) throw new Error("SUPABASE_RUNTIME_DATABASE_URL is required in production; keep migration credentials separate");
  }

  if (
    parsed.AUTH_PROVIDER === "supabase" &&
    (!parsed.SUPABASE_URL || !parsed.SUPABASE_ANON_KEY)
  ) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_ANON_KEY are required when AUTH_PROVIDER=supabase",
    );
  }

  /*
   * Google Cloud Storage validation
   */
  if (
    parsed.MEDIA_PROVIDER === "gcs" &&
    (
      !parsed.GCS_BUCKET ||
      !parsed.GCS_PROJECT_ID
    )
  ) {
    throw new Error(
      "GCS_BUCKET and GCS_PROJECT_ID are required when MEDIA_PROVIDER=gcs",
    );
  }

  /*
   * Supabase Storage validation
   */
  if (
    parsed.MEDIA_PROVIDER === "supabase" &&
    (
      !parsed.SUPABASE_URL ||
      !parsed.SUPABASE_SECRET_KEY
    )
  ) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SECRET_KEY are required when MEDIA_PROVIDER=supabase",
    );
  }

  if (
    parsed.MEDIA_PROVIDER === "r2" &&
    (!parsed.R2_ACCOUNT_ID || !parsed.R2_ACCESS_KEY_ID || !parsed.R2_SECRET_ACCESS_KEY || !parsed.R2_BUCKET)
  ) {
    throw new Error("R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET are required when MEDIA_PROVIDER=r2");
  }

  return {
    port:
      parsed.PORT,

    nodeEnv:
      parsed.NODE_ENV,

    corsOrigins:
      parsed.CORS_ORIGINS
        .split(",")
        .map(
          (origin) =>
            origin.trim(),
        )
        .filter(Boolean),

    trustProxy:
      parsed.TRUST_PROXY === "true",

    authProvider:
      parsed.AUTH_PROVIDER,

    mediaProvider:
      parsed.MEDIA_PROVIDER,

    dataDirectory:
      path.resolve(
        parsed.DATA_DIRECTORY,
      ),

    uploadDirectory:
      path.resolve(
        parsed.UPLOAD_DIRECTORY,
      ),

    maxUploadBytes:
      parsed.MAX_UPLOAD_BYTES,

    demoStoreId:
      parsed.DEMO_STORE_ID,

    firebaseProjectId:
      parsed.JELLY_FIREBASE_PROJECT_ID,

    gcsBucket:
      parsed.GCS_BUCKET,

    gcsProjectId:
      parsed.GCS_PROJECT_ID,

    /*
     * Supabase Storage
     */
    supabaseUrl:
      parsed.SUPABASE_URL,

    supabaseSecretKey:
      parsed.SUPABASE_SECRET_KEY,

    supabaseAnonKey:
      parsed.SUPABASE_ANON_KEY,

    supabaseMediaBucket:
      parsed.SUPABASE_MEDIA_BUCKET,

    r2: parsed.R2_ACCOUNT_ID && parsed.R2_ACCESS_KEY_ID && parsed.R2_SECRET_ACCESS_KEY && parsed.R2_BUCKET
      ? { accountId: parsed.R2_ACCOUNT_ID, accessKeyId: parsed.R2_ACCESS_KEY_ID, secretAccessKey: parsed.R2_SECRET_ACCESS_KEY, bucket: parsed.R2_BUCKET }
      : undefined,

    mediaPublicBase: parsed.MEDIA_PUBLIC_BASE?.replace(/\/$/, ""),
    pexelsApiKey: parsed.PEXELS_API_KEY,
    billingEnforced: parsed.BILLING_ENFORCED === "true",

    /*
     * Stripe
     */
    stripe:
      loadStripeConfig(
        environment,
        parsed.NODE_ENV === "production",
      ),
    billingStripe: loadBillingStripeConfig(environment),
  };
}

export interface BillingStripeConfig {
  secretKey: string;
  apiVersion: typeof STRIPE_API_VERSION;
  /** The plan's monthly price (STRIPE_BILLING_PRICE_ID, price_…). */
  priceId: string;
  /** The plan's yearly price (STRIPE_BILLING_ANNUAL_PRICE_ID, price_…); left out = monthly only. */
  annualPriceId?: string;
  /** Signing secret of the /webhooks/stripe/billing endpoint (STRIPE_BILLING_WEBHOOK_SECRET). */
  webhookSecret: string;
}

/**
 * Shops paying for Jellyshop (docs/plans/2026-11-23-phase-4-billing-and-limits.md, step 4d). Separate from the shops'
 * own Connect payments: it uses the platform account's key with one price and its own webhook secret.
 */
function loadBillingStripeConfig(environment: NodeJS.ProcessEnv): BillingStripeConfig | undefined {
  const priceId = environment.STRIPE_BILLING_PRICE_ID?.trim();
  const webhookSecret = environment.STRIPE_BILLING_WEBHOOK_SECRET?.trim();
  if (!priceId && !webhookSecret) return undefined;
  const secretKey = environment.STRIPE_SECRET_KEY?.trim();
  if (!priceId || !webhookSecret || !secretKey) throw new Error("STRIPE_BILLING_PRICE_ID, STRIPE_BILLING_WEBHOOK_SECRET and STRIPE_SECRET_KEY are all needed for billing");
  if (!priceId.startsWith("price_")) throw new Error("STRIPE_BILLING_PRICE_ID must be a Stripe price id (price_…)");
  if (!webhookSecret.startsWith("whsec_")) throw new Error("STRIPE_BILLING_WEBHOOK_SECRET must be a webhook signing secret (whsec_…)");
  for (const other of [environment.STRIPE_ACCOUNTS_V2_WEBHOOK_SECRET, environment.STRIPE_CONNECT_PAYMENTS_WEBHOOK_SECRET]) {
    if (other?.trim() === webhookSecret) throw new Error("STRIPE_BILLING_WEBHOOK_SECRET must differ from the Connect webhook secrets");
  }
  const annualPriceId = environment.STRIPE_BILLING_ANNUAL_PRICE_ID?.trim() || undefined;
  if (annualPriceId && !annualPriceId.startsWith("price_")) throw new Error("STRIPE_BILLING_ANNUAL_PRICE_ID must be a Stripe price id (price_…)");
  if (annualPriceId === priceId) throw new Error("STRIPE_BILLING_ANNUAL_PRICE_ID must differ from STRIPE_BILLING_PRICE_ID");
  return { secretKey, apiVersion: STRIPE_API_VERSION, priceId, ...(annualPriceId ? { annualPriceId } : {}), webhookSecret };
}
