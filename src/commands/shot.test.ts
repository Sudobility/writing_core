import { describe, expect, it } from 'vitest';
import { createSeededIdSource } from '../ids/id-source.js';
import { documentToJSON, materializeDocument } from '../model/json.js';
import { validateDocument } from '../model/validate/index.js';
import { openDocument } from '../read-model/open.js';
import { commandHarness } from './test-harness.js';

function sceneHarness() {
  const h = commandHarness();
  const made = h.replaceBody([
    ['st_scene_heading', 'INT. DINER - NIGHT'],
    ['st_shot', 'ON MAYA'],
    ['st_action', 'Maya waits.'],
  ]);
  return { h, sceneId: made[0]!, shotEl: made[1]! };
}

describe('shot commands', () => {
  it('creates shots for a scene, ordered within the scene', () => {
    const { h, sceneId } = sceneHarness();
    expect(h.run('shot.create', { sceneId, label: '1', description: 'Wide of the diner.', camera: { movement: 'static' } }).ok).toBe(true);
    expect(h.run('shot.create', { sceneId, label: '2', description: 'Push in on Maya.' }).ok).toBe(true);
    const shots = h.model.shots(sceneId);
    expect(shots.map((s) => s.label)).toEqual(['1', '2']);
    expect(shots[0]!.description.plain).toBe('Wide of the diner.');
    expect(shots[0]!.camera).toEqual({ movement: 'static' });
    expect(shots[0]!.pos < shots[1]!.pos).toBe(true);
  });

  it('links a shot to its script element and sets the back-ref', () => {
    const { h, sceneId, shotEl } = sceneHarness();
    expect(h.run('shot.create', { sceneId, elementId: shotEl, label: '1' }).ok).toBe(true);
    const shot = h.model.shots(sceneId)[0]!;
    expect(shot.elementId).toBe(shotEl);
    expect(h.model.elements().find((e) => e.id === shotEl)!.shotId).toBe(shot.id);
  });

  it('shot.create refuses a missing scene or element', () => {
    const { h, sceneId } = sceneHarness();
    expect(h.run('shot.create', { sceneId: 'el_000000000000000000000000ZZ' }).ok).toBe(false);
    expect(h.run('shot.create', { sceneId, elementId: 'el_000000000000000000000000ZZ' }).ok).toBe(false);
  });

  it('updates label, description and camera', () => {
    const { h, sceneId } = sceneHarness();
    h.run('shot.create', { sceneId, label: '1' });
    const id = h.model.shots(sceneId)[0]!.id;
    expect(h.run('shot.update', { shot: id, patch: { label: 'CU', description: 'Close on her hands.', camera: { lens: '85mm' } } }).ok).toBe(true);
    const s = h.model.shots(sceneId)[0]!;
    expect(s.label).toBe('CU');
    expect(s.description.plain).toBe('Close on her hands.');
    expect(s.camera).toEqual({ lens: '85mm' });
  });

  it('shot.delete removes the shot and clears the element back-ref', () => {
    const { h, sceneId, shotEl } = sceneHarness();
    h.run('shot.create', { sceneId, elementId: shotEl });
    const id = h.model.shots(sceneId)[0]!.id;
    expect(h.run('shot.delete', { shot: id }).ok).toBe(true);
    expect(h.model.shots(sceneId)).toHaveLength(0);
    expect(h.model.elements().find((e) => e.id === shotEl)!.shotId ?? null).toBeNull();
  });

  it('round-trips shots through JSON', () => {
    const { h, sceneId, shotEl } = sceneHarness();
    h.run('shot.create', { sceneId, elementId: shotEl, label: '1', description: 'Wide.', camera: { movement: 'pan' } });
    const json = documentToJSON(h.doc);
    const rebuilt = materializeDocument(json, { preserveIds: true, ids: createSeededIdSource(7) });
    const model2 = openDocument(rebuilt, { ids: createSeededIdSource(7), clock: () => 1, locale: 'en' });
    const s = model2.shots(sceneId)[0]!;
    expect(s.label).toBe('1');
    expect(s.description.plain).toBe('Wide.');
    expect(s.camera).toEqual({ movement: 'pan' });
    expect(s.elementId).toBe(shotEl);
  });

  it('reference repair drops a shot whose scene was deleted', () => {
    const { h, sceneId } = sceneHarness();
    h.run('shot.create', { sceneId, label: '1' });
    const shotId = h.model.shots(sceneId)[0]!.id;
    // Remove the scene heading element directly, orphaning the shot.
    h.doc.transact(() => h.doc.getMap('elements').delete(sceneId));
    const { issues, repair } = validateDocument(h.doc, { only: ['I10'] });
    expect(issues.some((i) => i.message.includes('scene dangles'))).toBe(true);
    repair();
    expect(h.doc.getMap('shots').has(shotId)).toBe(false);
  });
});
