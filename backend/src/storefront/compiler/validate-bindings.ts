import {
  isDynamicValueTypeCompatible,
  type CompilationDiagnostic,
  type DynamicBinding,
  type DynamicValueType,
} from "@jelly/storefront-schema";
import { getKit } from "@jelly/storefront-themes/kit";
import {
  listDynamicBindings,
  listInvalidDynamicSettings,
  listTemplateSections,
} from "./traversal.js";
import type {
  CompilerDynamicSourceResolver,
  CompilerRegistry,
  StorefrontCompilationInput,
} from "./types.js";

/** What a brand slot gives a setting. A list slot read by position gives one piece of text. */
const slotValueTypes = { text: ["string", "text"], photo: ["image"], collection: ["collection_reference"], list: ["string", "text"] } as const;

/**
 * A brand slot binding is sound when the design has no kit (it then shows its own starter content) or its kit lists
 * the slot and the slot's kind suits the setting it fills.
 */
export function brandBindingProblem(binding: Extract<DynamicBinding, { kind: "brand" }>, expectedType: DynamicValueType, themeId: string): string | null {
  const kit = getKit(themeId);
  if (!kit) return null;
  const slot = kit.slots.find(({ id }) => id === binding.slot);
  if (!slot) return `The design has no content slot called "${binding.slot}"`;
  if (slot.kind === "list" && binding.index === undefined) return `The list "${slot.label}" needs a position to fill a single setting`;
  return (slotValueTypes[slot.kind] as readonly string[]).includes(expectedType) ? null : `Setting expects ${expectedType} but "${slot.label}" is a ${slot.kind}`;
}

export async function validateBindings(
  input: StorefrontCompilationInput,
  registry: CompilerRegistry,
  sources: CompilerDynamicSourceResolver,
): Promise<CompilationDiagnostic[]> {
  const diagnostics: CompilationDiagnostic[] = [];
  for (const template of input.templates) {
    for (const visit of listTemplateSections(input, template)) {
      for (const invalid of listInvalidDynamicSettings(visit.section)) {
        diagnostics.push({
          severity: "error",
          code: "DYNAMIC_SOURCE_INVALID",
          message: invalid.message,
          location: {
            entityType: visit.source === "global" ? "global_section" : "template",
            entityId: visit.source === "global" ? visit.globalSectionId : template.id,
            sectionId: invalid.sectionId,
            ...(invalid.blockId ? { blockId: invalid.blockId } : {}),
            fieldKey: invalid.fieldKey,
          },
        });
      }

      for (const occurrence of listDynamicBindings(visit.section)) {
        const expectedType = registry.dynamicSettingType(
          occurrence.sectionType,
          occurrence.fieldKey,
          occurrence.blockType,
          input.theme,
        );
        if (!expectedType) continue;
        if (occurrence.binding.kind === "brand") {
          const problem = brandBindingProblem(occurrence.binding, expectedType, input.theme.id ?? input.theme.presetId);
          if (problem) {
            diagnostics.push({
              severity: "error",
              code: "DYNAMIC_SOURCE_INVALID",
              message: problem,
              location: {
                entityType: visit.source === "global" ? "global_section" : "template",
                entityId: visit.source === "global" ? visit.globalSectionId : template.id,
                sectionId: occurrence.sectionId,
                ...(occurrence.blockId ? { blockId: occurrence.blockId } : {}),
                fieldKey: occurrence.fieldKey,
              },
            });
          }
          continue;
        }
        try {
          const source = await sources.describeBinding(input.storeId, occurrence.binding, template.type);
          if (!isDynamicValueTypeCompatible(expectedType, source.valueType)) {
            diagnostics.push({
              severity: "error",
              code: "DYNAMIC_SOURCE_TYPE_MISMATCH",
              message: `Setting expects ${expectedType} but dynamic source returns ${source.valueType}`,
              location: {
                entityType: visit.source === "global" ? "global_section" : "template",
                entityId: visit.source === "global" ? visit.globalSectionId : template.id,
                sectionId: occurrence.sectionId,
                ...(occurrence.blockId ? { blockId: occurrence.blockId } : {}),
                fieldKey: occurrence.fieldKey,
              },
            });
          }
        } catch (error) {
          diagnostics.push({
            severity: "error",
            code: "DYNAMIC_SOURCE_INVALID",
            message: error instanceof Error ? error.message : "Dynamic source is invalid",
            location: {
              entityType: visit.source === "global" ? "global_section" : "template",
              entityId: visit.source === "global" ? visit.globalSectionId : template.id,
              sectionId: occurrence.sectionId,
              ...(occurrence.blockId ? { blockId: occurrence.blockId } : {}),
              fieldKey: occurrence.fieldKey,
            },
          });
        }
      }
    }
  }
  return diagnostics;
}
