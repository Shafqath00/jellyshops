import { expect, it } from "vitest";
import { getBlockDefinition, getSectionDefinition, type ControlDefinition } from "@jelly/storefront-registry";
import { getThemeDefinition, resolveTheme, validateThemeManifest, validateThemeSettings } from "@jelly/storefront-themes";
import starter from "../../../packages/storefront-themes/src/themes/jelly-resthaven/starter.json";
import { applySettingsPatch, settingsForView, type SettingsNode } from "@/features/store-editor/mobile-settings";

const sections = new Set(Object.values(starter.globalSections).map(section => section.type));
for (const page of Object.values(starter.templates)) {
  for (const item of page.sections) if ("section" in item && item.section) sections.add(item.section.type);
}
const blocks = new Set<string>();
const definitions = Array.from(sections, type => getSectionDefinition(type)!);
for (const section of definitions) for (const type of section.allowedBlockTypes) blocks.add(type);
for (const type of blocks) for (const child of getBlockDefinition(type)!.allowedBlockTypes ?? []) blocks.add(child);

function values(control: ControlDefinition): unknown[] {
  if (control.key === "customCss") return [".audit { color: #123456; }"];
  if (control.key === "countdownTo") return ["2030-12-01 18:00"];
  switch (control.type) {
    case "select": case "segmented": return control.options.map(option => option.value);
    case "range": case "number": case "spacing": return [control.min, control.max];
    case "checkbox": return [false, true];
    case "color": return ["#124578"];
    case "image": return [{ url: "https://example.com/a.jpg", alt: "Bedding" }];
    case "link": return ["/collections/bedding"];
    case "collection": case "product": return ["audit-id"];
    case "font": return ["Inter"];
    default: return ["Audit"];
  }
}

it("retains each Resthaven control through editor edits, schema parsing and device resets", () => {
  const failures = new Set<string>();
  let controls = 0, variants = 0, overrides = 0;
  for (const def of [...definitions, ...Array.from(blocks, type => getBlockDefinition(type)!)]) {
    const original: SettingsNode = { settings: def.defaultSettings };
    for (const control of def.controls) {
      const key = control.key;
      controls++;
      for (const value of def.type === "app" && key === "url" ? ["https://calendly.com/your-shop/visit"] : values(control)) {
        variants++;
        const patch = { ...(def.type === "app" && key === "url" ? { provider: "calendly" } : {}), [key]: value };
        const edited = applySettingsPatch(original, patch, def.controls, "desktop");
        const result = def.settingsSchema.safeParse(JSON.parse(JSON.stringify(edited.settings)));
        if (!result.success || JSON.stringify((result.data as Record<string, unknown>)[key]) !== JSON.stringify(value)) {
          failures.add([def.type, key, JSON.stringify(value), result.success ? JSON.stringify((result.data as Record<string, unknown>)[key]) : result.error.issues[0]?.message].join(" "));
        }
        if (!control.mobile || value === "") continue;
        for (const device of ["mobile", "tablet"] as const) {
          overrides++;
          const changed = applySettingsPatch(original, patch, def.controls, device);
          expect(settingsForView(changed, def.controls, device)[key]).toEqual(value);
          expect(changed.settings).toEqual(original.settings);
          expect(applySettingsPatch(changed, { [key]: undefined }, def.controls, device)).toEqual(original);
        }
      }
    }
  }
  console.log({ sections: sections.size, blocks: blocks.size, controls, variants, overrides });
  expect([...failures]).toEqual([]);
});

it("accepts and resolves each Resthaven theme setting independently", () => {
  const id = "jelly-resthaven";
  const schema = validateThemeManifest(getThemeDefinition(id)!.manifest).settingsSchema;
  const failures: string[] = [];
  let cases = 0;
  for (const field of schema) {
    const choices = field.options?.map(option => option.value) ??
      (field.type === "checkbox" ? [true, false] :
       field.type === "range" ? [field.min, field.max] :
       field.type === "color" ? ["#184578"] :
       field.type === "image" || field.type === "url" ? ["https://example.com/a.jpg"] :
       field.id === "advanced.customCss" ? [".audit { color: #123456; }"] : ["Audit"]);
    for (const value of choices) {
      cases++;
      const path = field.id.split(".");
      const patch = path.reduceRight<unknown>((child, key) => ({ [key]: child }), value) as Record<string, unknown>;
      const issues = validateThemeSettings(id, patch);
      const resolved = resolveTheme(id, patch).settings;
      const saved = path.reduce<unknown>((obj, key) => (obj as Record<string, unknown>)?.[key], resolved);
      if (value === undefined || issues.length || saved !== value) failures.push(`${field.id}: ${value} -> ${saved}`);
    }
  }
  console.log({ fields: schema.length, cases });
  expect(failures).toEqual([]);
}, 60000);
