"use client";

import { FieldsSkeleton } from "@/components/admin/loading";
import { useState } from "react";
import { MetafieldFields } from "../metafields/metafield-fields";
import type { InputContext } from "../metafields/metafield-input";
import { NewDefinitionForm } from "../metafields/new-definition-form";
import type { ProductMetafields } from "../metafields/use-product-metafields";
import { Section } from "./section-parts";

type Props = {
  collapsible?: boolean;
  state: ProductMetafields;
  context: InputContext;
  /** Seller can create fields only with permission; the server decides, so this just hides a button that would fail. */
  canCreate?: boolean;
};

/** Extra details about the product that are not part of the standard form: material, care, a size guide link... */
export function MetafieldsSection({ state, context, canCreate = true, collapsible }: Props) {
  const [adding, setAdding] = useState(false);
  const { productDefinitions } = state;

  return (
    <Section collapsible={collapsible && !state.loading && productDefinitions.length === 0 && !state.loadError} summary="Add extra product details such as materials and care instructions." title="Extra fields" hint="Details your shop can show, like a size guide. Set a field up once, then fill it in on any product.">
      {state.loading && <FieldsSkeleton label="Loading your extra fields…" />}
      {state.loadError && <p role="alert" className="text-[13px] font-semibold text-destructive">{state.loadError}</p>}

      {!state.loading && !state.loadError && productDefinitions.length === 0 && !adding && (
        <p className="text-[13px] text-muted-foreground">No extra fields yet.{canCreate ? " Add one for a detail you want on many products, like a size guide." : ""}</p>
      )}

      {productDefinitions.length > 0 && <MetafieldFields owner="product" definitions={productDefinitions} state={state} context={context} idPrefix="mf-product" />}

      {adding ? (
        <NewDefinitionForm ownerType="product" onCreate={(input) => state.createDefinition(input)} onCreated={() => setAdding(false)} onCancel={() => setAdding(false)} />
      ) : (
        canCreate && !state.loading && <button type="button" className="h-9 rounded-lg border border-border bg-card px-3.5 text-[13px] font-semibold hover:bg-muted" onClick={() => setAdding(true)}>Add an extra field</button>
      )}
    </Section>
  );
}
