// src/commands/shot.ts
// Write commands for SHOTs (spec: shooting-script shots, one or more per scene). A `ShotJSON` records a
// camera setup within a scene (`sceneId` = the scene-heading element id) and optionally links to the
// `shot`-role script element that introduces it (`elementId`; the element carries `shotId` back). The
// `shots` collection + schema + read-model + round-trip already exist; these are the mutations.
import * as Y from 'yjs';
import { z } from 'zod/v4';
import { newId } from '../ids/ids.js';
import { writeTextKeyed } from '../model/json.js';
import { comparePositions, positionBetween } from '../model/positions.js';
import { writeTextJSON } from '../model/ytext.js';
import { idSchema } from '../schema/primitives.js';
import { JsonValue } from '../schema/primitives.js';
import { textJSONFromPlain } from '../schema/text.js';
import { bodyElements } from './element-ops.js';
import { defineCommand } from './registry.js';
import type { CommandContext, CommandResult, CommandSpec } from './types.js';

type YMap = Y.Map<unknown>;

const spec = <P>(id: string, params: z.ZodType<P>, run: (ctx: CommandContext, p: P) => CommandResult) =>
  defineCommand(id, params, run, { scope: 'beatBoard' });

const ShotIdParam = idSchema('shot');
const ElementIdParam = idSchema('el');
const Camera = z.record(z.string(), JsonValue);

const shotsMap = (ctx: CommandContext) => ctx.doc.getMap<unknown>('shots');
const shotRecord = (ctx: CommandContext, id: string) => shotsMap(ctx).get(id) as YMap | undefined;

/** Highest existing shot `pos` within one scene, so a new shot appends after the scene's current shots. */
function lastShotPos(ctx: CommandContext, sceneId: string): string | null {
  let max: string | null = null;
  for (const v of shotsMap(ctx).values()) {
    const m = v as YMap;
    if (m.get('sceneId') !== sceneId) continue;
    const p = String(m.get('pos'));
    if (max === null || comparePositions(p, max) > 0) max = p;
  }
  return max;
}

export const SHOT_COMMANDS: CommandSpec<never>[] = [
  spec('shot.create', z.object({
    sceneId: ElementIdParam,
    elementId: ElementIdParam.nullable().optional(),
    label: z.string().optional(),
    description: z.string().optional(),
    camera: Camera.optional(),
    /** Insert after this sibling shot (same scene) instead of at the end. */
    after: ShotIdParam.nullable().optional(),
  }), (ctx, p) => {
    const body = bodyElements(ctx.doc);
    if (!body.has(p.sceneId)) return { ok: false, reason: 'notFound' };
    if (p.elementId && !body.has(p.elementId)) return { ok: false, reason: 'notFound' };
    const id = newId('shot', ctx.ids);
    let pos: string;
    if (p.after) {
      const anchor = shotRecord(ctx, p.after);
      if (!anchor || anchor.get('sceneId') !== p.sceneId) return { ok: false, reason: 'notFound' };
      const afterPos = String(anchor.get('pos'));
      let next: string | null = null;
      for (const v of shotsMap(ctx).values()) {
        const m = v as YMap;
        if (m.get('sceneId') !== p.sceneId) continue;
        const q = String(m.get('pos'));
        if (comparePositions(q, afterPos) > 0 && (next === null || comparePositions(q, next) < 0)) next = q;
      }
      pos = positionBetween(afterPos, next, ctx.ids);
    } else {
      pos = positionBetween(lastShotPos(ctx, p.sceneId), null, ctx.ids);
    }
    writeTextKeyed(shotsMap(ctx), id, {
      id, sceneId: p.sceneId, pos, elementId: p.elementId ?? null, range: null,
      label: p.label ?? '', description: textJSONFromPlain(p.description ?? ''),
      camera: p.camera ?? {}, attributes: {}, createdBy: ctx.actor.userId, createdAt: ctx.clock(),
    }, ['description'], [], ['camera', 'attributes']);
    if (p.elementId) (body.get(p.elementId) as YMap).set('shotId', id);
    return { ok: true };
  }),

  spec('shot.update', z.object({
    shot: ShotIdParam,
    patch: z.object({
      label: z.string().optional(),
      description: z.string().optional(),
      camera: Camera.optional(),
      elementId: ElementIdParam.nullable().optional(),
    }),
  }), (ctx, p) => {
    const m = shotRecord(ctx, p.shot);
    if (!m) return { ok: false, reason: 'notFound' };
    const body = bodyElements(ctx.doc);
    if (p.patch.elementId && !body.has(p.patch.elementId)) return { ok: false, reason: 'notFound' };
    if (p.patch.label !== undefined) m.set('label', p.patch.label);
    if (p.patch.description !== undefined) {
      writeTextJSON(m.set('description', new Y.Text()), textJSONFromPlain(p.patch.description));
    }
    if (p.patch.camera !== undefined) {
      const cam = m.set('camera', new Y.Map<unknown>()) as YMap;
      for (const [k, v] of Object.entries(p.patch.camera)) cam.set(k, v);
    }
    if (p.patch.elementId !== undefined) {
      // Move the shotId back-ref: clear the old element, point the new one here.
      const prev = m.get('elementId');
      if (typeof prev === 'string') {
        const prevEl = body.get(prev) as YMap | undefined;
        if (prevEl?.get('shotId') === p.shot) prevEl.delete('shotId');
      }
      m.set('elementId', p.patch.elementId);
      if (p.patch.elementId) (body.get(p.patch.elementId) as YMap).set('shotId', p.shot);
    }
    return { ok: true };
  }),

  spec('shot.delete', z.object({ shot: ShotIdParam }), (ctx, p) => {
    if (!shotRecord(ctx, p.shot)) return { ok: false, reason: 'notFound' };
    // Clear shotId back-refs on any element pointing at this shot.
    for (const v of bodyElements(ctx.doc).values()) {
      const el = v as YMap;
      if (el.get('shotId') === p.shot) el.delete('shotId');
    }
    shotsMap(ctx).delete(p.shot);
    return { ok: true };
  }),
];
