import * as Y from 'yjs';
import { createSeededIdSource } from '../ids/id-source.js';
import { type ElementId, newId } from '../ids/ids.js';
import { createDocument } from '../model/create.js';
import { insertElementRecord } from '../model/element-record.js';
import { generatePositions } from '../model/positions.js';
import { type OpenDocumentOptions, openDocument } from '../read-model/open.js';
import type { TemplateJSON } from '../schema/template.js';
import { screenplayStandard } from '../templates/builtin/screenplay-standard.js';
import { registerBuiltinCommands } from './builtin.js';
import { executeCommand } from './execute.js';
import { type OriginKind, createSessionOrigins } from './origin.js';
// The layout engine is loaded lazily (see ../layout/engine-hook.ts): the command registry does NOT
// statically import it, so `page.lock` degrades to `layoutEngineNotReady` until a consumer loads the
// engine — in a real session the editor does, at runtime. The command test suite exercises page.lock
// (batch-equivalence, undo-property), so load the engine here, once, for its self-registration side
// effect (layout-document.ts calls provideLayoutEngine on load). This gives the harness the same
// fully-loaded engine a real session has; it is a no-op payload in Node, where bundle size is moot.
import '../engine.js';

export const TEST_ACTOR = { userId: 'u1', displayName: 'Writer', color: '#224466', kind: 'human' as const };

export function commandHarness(template: TemplateJSON = screenplayStandard, seed = 90, modelOptions: OpenDocumentOptions = {}) {
  registerBuiltinCommands();
  let clock = 1_000;
  const ids = createSeededIdSource(seed);
  const doc = createDocument({ template, uid: TEST_ACTOR.userId, ids, clock: () => clock });
  // Repair-on-open defaults to true here too (Task 16), same as any real document open, so the
  // command suite exercises the real interaction between repair and commands. A test that needs
  // a deliberately malformed document to stay malformed (e.g. to prove a command refuses cleanly
  // against it) passes `{ repair: false }`.
  const model = openDocument(doc, { ids, clock: () => clock, locale: 'en' }, modelOptions);
  const origins = createSessionOrigins(TEST_ACTOR);
  const elements = doc.getMap<unknown>('elements');
  return {
    doc, model, ids, origins,
    now: () => clock,
    tick: (ms: number) => { clock += ms; },
    run: (id: string, params: unknown, kind: OriginKind = 'local-command', groupKey?: string) =>
      executeCommand({ doc, model, ids, actor: TEST_ACTOR, origin: origins.make(kind, { commandId: id, ...(groupKey ? { groupKey } : {}) }), capabilities: new Set(['write', 'comment', 'lockAdmin', 'revisionAdmin'] as const), clock: () => clock, command: { id, params } }),
    body: () => model.elements().map((e) => ({ id: e.id, style: e.style as string, text: e.text.plain })),
    replaceBody(rows: [string, string][]): ElementId[] {
      const made: ElementId[] = [];
      doc.transact(() => {
        for (const k of [...elements.keys()]) elements.delete(k);
        const pos = generatePositions(rows.length, null, null, null);
        rows.forEach(([style, text], i) => {
          const id = newId('el', ids);
          insertElementRecord(elements, { id, pos: pos[i]!, style: style as never, text: { plain: text, runs: text ? [{ text, attrs: {} }] : [], embeds: [] } }, { createdBy: 'u1', createdAt: 0, editedBy: 'u1', editedAt: 0 });
          made.push(id);
        });
      });
      return made;
    },
    textMap: (id: ElementId) => (elements.get(id) as Y.Map<unknown>).get('text') as Y.Text,
    delta: (id: ElementId) => ((elements.get(id) as Y.Map<unknown>).get('text') as Y.Text).toDelta(),
  };
}
