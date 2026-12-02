// src/commands/beat.ts
// Write commands for the beat sheet / beat board (spec: beats + beat-to-beat links). The `beats`,
// `beatLinks` collections and their schema/read-model/round-trip already exist in writing_core; these
// are the mutations the sheet and board UIs drive. Scope `beatBoard` (commands/types.ts).
import * as Y from 'yjs';
import { z } from 'zod/v4';
import { type StyleId, newId } from '../ids/ids.js';
import { writeTextKeyed } from '../model/json.js';
import { comparePositions, positionBetween } from '../model/positions.js';
import { writeTextJSON } from '../model/ytext.js';
import { HexColor, idSchema } from '../schema/primitives.js';
import { textJSONFromPlain } from '../schema/text.js';
import { SCENE_ROLES } from '../schema/vocab.js';
import { resolveStyle } from '../template/resolve.js';
import { bodyElements } from './element-ops.js';
import { defineCommand } from './registry.js';
import type { CommandContext, CommandResult, CommandSpec } from './types.js';

type YMap = Y.Map<unknown>;

const spec = <P>(id: string, params: z.ZodType<P>, run: (ctx: CommandContext, p: P) => CommandResult) =>
  defineCommand(id, params, run, { scope: 'beatBoard' });

const BeatIdParam = idSchema('beat');
const ElementIdParam = idSchema('el');
const Board = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number(), z: z.number() });
const Anchor = z.object({ elementId: ElementIdParam });

const beatsMap = (ctx: CommandContext) => ctx.doc.getMap<unknown>('beats');
const beatLinksMap = (ctx: CommandContext) => ctx.doc.getMap<unknown>('beatLinks');
const beatRecord = (ctx: CommandContext, id: string) => beatsMap(ctx).get(id) as YMap | undefined;

/** Highest existing beat `pos`, so a new beat appends after every current one. */
function lastBeatPos(ctx: CommandContext): string | null {
  let max: string | null = null;
  for (const v of beatsMap(ctx).values()) {
    const p = String((v as YMap).get('pos'));
    if (max === null || comparePositions(p, max) > 0) max = p;
  }
  return max;
}

/** Replace a beat's `title`/`body` with fresh Y.Text (writeTextJSON requires an empty target). */
function setText(m: YMap, key: 'title' | 'body', value: string): void {
  writeTextJSON(m.set(key, new Y.Text()), textJSONFromPlain(value));
}

export const BEAT_COMMANDS: CommandSpec<never>[] = [
  spec('beat.create', z.object({
    title: z.string().optional(), body: z.string().optional(), color: HexColor.nullable().optional(),
    board: Board.nullable().optional(), anchor: Anchor.nullable().optional(),
    /** Place after this beat instead of at the end (used by template seeding to preserve order). */
    after: BeatIdParam.nullable().optional(),
  }), (ctx, p) => {
    if (p.anchor && !bodyElements(ctx.doc).has(p.anchor.elementId)) return { ok: false, reason: 'notFound' };
    const id = newId('beat', ctx.ids);
    let pos: string;
    if (p.after) {
      const anchorBeat = beatRecord(ctx, p.after);
      if (!anchorBeat) return { ok: false, reason: 'notFound' };
      const afterPos = String(anchorBeat.get('pos'));
      // Next beat after `after`, by pos, to insert between.
      let next: string | null = null;
      for (const v of beatsMap(ctx).values()) {
        const q = String((v as YMap).get('pos'));
        if (comparePositions(q, afterPos) > 0 && (next === null || comparePositions(q, next) < 0)) next = q;
      }
      pos = positionBetween(afterPos, next, ctx.ids);
    } else {
      pos = positionBetween(lastBeatPos(ctx), null, ctx.ids);
    }
    writeTextKeyed(beatsMap(ctx), id, {
      id, pos, title: textJSONFromPlain(p.title ?? ''), body: textJSONFromPlain(p.body ?? ''),
      color: p.color ?? null, imageAssetId: null, board: p.board ?? null, boneyard: false,
      plot: null, storylineIds: [], arc: {}, lane: null, anchor: p.anchor ?? null,
      createdBy: ctx.actor.userId, createdAt: ctx.clock(),
    }, ['title', 'body'], ['storylineIds'], ['arc']);
    return { ok: true };
  }),

  spec('beat.update', z.object({
    beat: BeatIdParam,
    patch: z.object({
      title: z.string().optional(), body: z.string().optional(), color: HexColor.nullable().optional(),
      board: Board.nullable().optional(), anchor: Anchor.nullable().optional(), boneyard: z.boolean().optional(),
      imageAssetId: idSchema('asset').nullable().optional(),
    }),
  }), (ctx, p) => {
    const m = beatRecord(ctx, p.beat);
    if (!m) return { ok: false, reason: 'notFound' };
    if (p.patch.anchor && !bodyElements(ctx.doc).has(p.patch.anchor.elementId)) return { ok: false, reason: 'notFound' };
    if (p.patch.title !== undefined) setText(m, 'title', p.patch.title);
    if (p.patch.body !== undefined) setText(m, 'body', p.patch.body);
    if (p.patch.color !== undefined) m.set('color', p.patch.color);
    if (p.patch.board !== undefined) m.set('board', p.patch.board);
    if (p.patch.anchor !== undefined) m.set('anchor', p.patch.anchor);
    if (p.patch.boneyard !== undefined) m.set('boneyard', p.patch.boneyard);
    if (p.patch.imageAssetId !== undefined) m.set('imageAssetId', p.patch.imageAssetId);
    return { ok: true };
  }),

  spec('beat.delete', z.object({ beat: BeatIdParam }), (ctx, p) => {
    if (!beatRecord(ctx, p.beat)) return { ok: false, reason: 'notFound' };
    // Drop links touching this beat.
    const links = beatLinksMap(ctx);
    for (const [id, v] of [...links.entries()]) {
      const l = v as YMap;
      if (l.get('from') === p.beat || l.get('to') === p.beat) links.delete(id);
    }
    // Unassign any scene pointing at this beat (mirrors reference-repair I10, done eagerly here).
    for (const v of bodyElements(ctx.doc).values()) {
      const scene = (v as YMap).get('scene');
      if (scene instanceof Y.Map && scene.get('beatId') === p.beat) scene.set('beatId', null);
    }
    beatsMap(ctx).delete(p.beat);
    return { ok: true };
  }),

  spec('beat.reorder', z.object({
    beat: BeatIdParam,
    to: z.union([z.object({ after: BeatIdParam.nullable() }), z.object({ before: BeatIdParam })]),
  }), (ctx, p) => {
    const m = beatRecord(ctx, p.beat);
    if (!m) return { ok: false, reason: 'notFound' };
    const ordered = [...beatsMap(ctx).entries()]
      .map(([id, v]) => ({ id, pos: String((v as YMap).get('pos')) }))
      .filter((b) => b.id !== p.beat)
      .sort((a, b) => comparePositions(a.pos, b.pos));
    const to = p.to;
    let after: string | null;
    let before: string | null;
    if ('after' in to) {
      if (to.after === null) {
        after = null;
        before = ordered[0]?.pos ?? null;
      } else {
        const i = ordered.findIndex((b) => b.id === to.after);
        if (i < 0) return { ok: false, reason: 'notFound' };
        after = ordered[i]!.pos;
        before = ordered[i + 1]?.pos ?? null;
      }
    } else {
      const i = ordered.findIndex((b) => b.id === to.before);
      if (i < 0) return { ok: false, reason: 'notFound' };
      after = ordered[i - 1]?.pos ?? null;
      before = ordered[i]!.pos;
    }
    m.set('pos', positionBetween(after, before, ctx.ids));
    return { ok: true };
  }),

  spec('beat.link', z.object({
    from: BeatIdParam, to: BeatIdParam,
    style: z.enum(['arrow', 'line', 'dashed']).optional(), label: z.string().optional(), color: HexColor.nullable().optional(),
  }), (ctx, p) => {
    if (p.from === p.to) return { ok: false, reason: 'notApplicable' };
    if (!beatRecord(ctx, p.from) || !beatRecord(ctx, p.to)) return { ok: false, reason: 'notFound' };
    const links = beatLinksMap(ctx);
    // Collapse a duplicate directed link instead of stacking arrows.
    for (const v of links.values()) {
      const l = v as YMap;
      if (l.get('from') === p.from && l.get('to') === p.to) return { ok: true };
    }
    const id = newId('lnk', ctx.ids);
    const link = links.set(id, new Y.Map<unknown>()) as YMap;
    link.set('id', id);
    link.set('from', p.from);
    link.set('to', p.to);
    link.set('label', p.label ?? '');
    link.set('style', p.style ?? 'arrow');
    link.set('color', p.color ?? null);
    return { ok: true };
  }),

  spec('beat.unlink', z.object({ link: idSchema('lnk') }), (ctx, p) => {
    const links = beatLinksMap(ctx);
    if (!links.has(p.link)) return { ok: false, reason: 'notFound' };
    links.delete(p.link);
    return { ok: true };
  }),

  // Assign (or clear, with `beatId: null`) the beat a scene belongs to. Mirrors `scene.setSynopsis`'s
  // heading resolution (resolve against the Y.Doc so it works mid-batch; require a scene-start role).
  defineCommand('scene.setBeat', z.object({ scene: ElementIdParam, beatId: BeatIdParam.nullable() }), (ctx, p): CommandResult => {
    const heading = bodyElements(ctx.doc).get(p.scene) as YMap | undefined;
    if (!heading) return { ok: false, reason: 'notFound' };
    const template = ctx.model.template();
    const style = heading.get('style') as StyleId;
    if (!template.styles.some((s) => s.id === style)) return { ok: false, reason: 'notFound' };
    if (!(SCENE_ROLES as readonly string[]).includes(resolveStyle(template, style).role)) return { ok: false, reason: 'notFound' };
    if (p.beatId !== null && !beatRecord(ctx, p.beatId)) return { ok: false, reason: 'notFound' };
    let scene = heading.get('scene');
    if (!(scene instanceof Y.Map)) {
      scene = heading.set('scene', new Y.Map<unknown>());
      const m = scene as YMap;
      m.set('synopsis', new Y.Text());
      m.set('color', null);
      m.set('title', '');
      m.set('locationId', null);
      m.set('storyDay', '');
      m.set('arcBeats', new Y.Map<unknown>());
      m.set('storylineIds', new Y.Map<unknown>());
      m.set('omit', null);
      m.set('beatId', null);
      m.set('versions', new Y.Array<unknown>());
      m.set('estimatedSeconds', null);
    }
    (scene as YMap).set('beatId', p.beatId);
    return { ok: true };
  }, { scope: 'structure' }),
];
