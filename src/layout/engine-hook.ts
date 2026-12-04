// A tiny indirection so synchronous commands can run a full document layout WITHOUT statically importing the
// layout engine. `commands/locking.ts`'s `page.lock` needs `layoutDocument`, and `registerBuiltinCommands` imports
// every command module eagerly — so a direct `import { layoutDocument }` there dragged the engine and its ~10 MB of
// generated font tables into every consumer that merely registers commands (the document session, hence the whole
// app's initial bundle). Routing through this hook keeps `locking.ts` light: the engine module self-registers
// `layoutDocument` here when it is lazily loaded (see the bottom of `layout-document.ts`), and the command calls
// `runLayout` at runtime — by which point the editor has loaded the engine.
//
// Every import below is type-only (erased at build time), so this module has no runtime dependencies and never
// pulls the font tables.
import type { DocumentModel } from '../read-model/open.js';
import type { EmbeddedTemplateJSON } from '../schema/document.js';
import type { DocLayout, LayoutDocumentOptions } from './layout-document.js';

type LayoutFn = (model: DocumentModel, template?: EmbeddedTemplateJSON, options?: LayoutDocumentOptions) => DocLayout;

let impl: LayoutFn | null = null;

/** Called once by the layout engine when it loads (lazily). Idempotent. */
export function provideLayoutEngine(fn: LayoutFn): void {
  impl = fn;
}

/** Whether the layout engine has been loaded and registered yet. */
export function isLayoutEngineReady(): boolean {
  return impl !== null;
}

/**
 * Run a full document layout. Throws if the engine has not been loaded yet — callers that might run before the
 * editor has mounted should guard with {@link isLayoutEngineReady} and degrade gracefully.
 */
export function runLayout(model: DocumentModel, template?: EmbeddedTemplateJSON, options?: LayoutDocumentOptions): DocLayout {
  if (!impl) {
    throw new Error(
      'layout engine not loaded: import "@sudobility/writing_core/engine" (or open the editor, which loads it) ' +
        'before running a layout-dependent command such as page.lock',
    );
  }
  return impl(model, template, options);
}
