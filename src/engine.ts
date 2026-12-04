// `@sudobility/writing_core/engine` — the heavy layout/font engine, kept OUT of the package root barrel.
//
// `layoutDocument` and the font registry/shaping it needs pull in ~10 MB of generated font-metric and
// face-registry tables (`fonts/fwm`, `fonts/generated/registry.generated` → `FACES`). Re-exporting them from the
// root barrel forced every consumer of the root (e.g. the document model and id utilities) to bundle those tables
// eagerly — Rollup cannot tree-shake named re-exports back out of writing_core's large, `export *`-heavy root.
//
// Importing anything from this subpath opts into that payload, so callers that only lay documents out should load
// it behind a dynamic `import()` (writing_ui's `layout-engine.ts` does exactly this). The root barrel still
// exports the lightweight layout *types* (DocLayout/DocPage/DocLine/…) since types are erased at build time.
export {
  layoutDocument,
  getRawFilledPages,
  type LayoutDocumentOptions,
  type DocLayout,
  type DocPage,
  type DocLine,
  type DocDecoration,
} from "./layout/layout-document.js";

// Font registry / metrics / fallback (previously root-barrel exports).
export {
  FWM_MAGIC,
  FWM_FORMAT_VERSION,
  encodeFwm,
  decodeFwm,
  advanceTableFor,
  type FwmInput,
  type FwmRange,
  type AdvanceTable,
} from "./fonts/fwm.js";
export { FONT_ALIASES, aliasFor } from "./fonts/aliases.js";
export { createFontRegistry, type FontRegistryHandle, type CreateFontRegistryOptions } from "./fonts/registry.js";
export { fallbackChain, tofuFace, scriptOf, cjkRegion, type FallbackScript } from "./fonts/fallback.js";

// HarfBuzz shaper (loads the same FACES registry).
export {
  HARFBUZZ_CORE_VERSION,
  createHarfBuzzShaper,
  type HarfBuzzDeps,
  type HbModule,
} from "./text/harfbuzz.js";
