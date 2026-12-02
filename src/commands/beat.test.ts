import { describe, expect, it } from 'vitest';
import { createSeededIdSource } from '../ids/id-source.js';
import { documentToJSON, materializeDocument } from '../model/json.js';
import { validateDocument } from '../model/validate/index.js';
import { openDocument } from '../read-model/open.js';
import { commandHarness } from './test-harness.js';

/** A one-scene body; the heading element id is the scene id. */
function sceneHarness() {
  const h = commandHarness();
  const [heading] = h.replaceBody([
    ['st_scene_heading', 'INT. DINER - NIGHT'],
    ['st_action', 'Maya waits.'],
  ]);
  return { h, sceneId: heading! };
}

describe('beat commands', () => {
  it('creates beats appended in order, with title/body text', () => {
    const { h } = sceneHarness();
    expect(h.run('beat.create', { title: 'Opening Image', body: 'We meet Maya.' }).ok).toBe(true);
    expect(h.run('beat.create', { title: 'Catalyst' }).ok).toBe(true);
    const beats = h.model.beats();
    expect(beats.map((b) => b.title.plain)).toEqual(['Opening Image', 'Catalyst']);
    expect(beats[0]!.body.plain).toBe('We meet Maya.');
    // Monotonic positions keep the sheet order stable.
    expect(beats[0]!.pos < beats[1]!.pos).toBe(true);
  });

  it('create with `after` inserts between neighbours', () => {
    const { h } = sceneHarness();
    h.run('beat.create', { title: 'A' });
    h.run('beat.create', { title: 'C' });
    const [a, c] = h.model.beats();
    expect(h.run('beat.create', { title: 'B', after: a!.id }).ok).toBe(true);
    expect(h.model.beats().map((b) => b.title.plain)).toEqual(['A', 'B', 'C']);
    expect(c).toBeDefined();
  });

  it('updates title, color, board geometry, anchor and boneyard', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'Beat' });
    const id = h.model.beats()[0]!.id;
    expect(h.run('beat.update', { beat: id, patch: { title: 'Renamed', color: '#112233', boneyard: true, board: { x: 10, y: 20, w: 100, h: 60, z: 1 }, anchor: { elementId: sceneId } } }).ok).toBe(true);
    const b = h.model.beats()[0]!;
    expect(b.title.plain).toBe('Renamed');
    expect(b.color).toBe('#112233');
    expect(b.boneyard).toBe(true);
    expect(b.board).toEqual({ x: 10, y: 20, w: 100, h: 60, z: 1 });
    expect(b.anchor).toEqual({ elementId: sceneId });
  });

  it('beat.update refuses an anchor to a missing element', () => {
    const { h } = sceneHarness();
    h.run('beat.create', { title: 'Beat' });
    const id = h.model.beats()[0]!.id;
    const r = h.run('beat.update', { beat: id, patch: { anchor: { elementId: 'el_000000000000000000000000ZZ' } } });
    expect(r.ok).toBe(false);
  });

  it('reorders a beat to the front', () => {
    const { h } = sceneHarness();
    for (const t of ['A', 'B', 'C']) h.run('beat.create', { title: t });
    const beats = h.model.beats();
    expect(h.run('beat.reorder', { beat: beats[2]!.id, to: { after: null } }).ok).toBe(true);
    expect(h.model.beats().map((b) => b.title.plain)).toEqual(['C', 'A', 'B']);
  });

  it('links two beats and collapses duplicate links', () => {
    const { h } = sceneHarness();
    h.run('beat.create', { title: 'A' });
    h.run('beat.create', { title: 'B' });
    const [a, b] = h.model.beats();
    expect(h.run('beat.link', { from: a!.id, to: b!.id, style: 'dashed', label: 'leads to' }).ok).toBe(true);
    expect(h.run('beat.link', { from: a!.id, to: b!.id }).ok).toBe(true); // duplicate: no-op
    expect([...h.doc.getMap('beatLinks').keys()]).toHaveLength(1);
  });

  it('beat.link refuses a self link', () => {
    const { h } = sceneHarness();
    h.run('beat.create', { title: 'A' });
    const a = h.model.beats()[0]!;
    expect(h.run('beat.link', { from: a.id, to: a.id }).ok).toBe(false);
  });

  it('deleting a beat drops its links and unassigns its scenes', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'A' });
    h.run('beat.create', { title: 'B' });
    const [a, b] = h.model.beats();
    h.run('beat.link', { from: a!.id, to: b!.id });
    h.run('scene.setBeat', { scene: sceneId, beatId: a!.id });
    expect(h.model.scenes()[0]!.beatId).toBe(a!.id);

    expect(h.run('beat.delete', { beat: a!.id }).ok).toBe(true);
    expect(h.model.beats().map((x) => x.title.plain)).toEqual(['B']);
    expect([...h.doc.getMap('beatLinks').keys()]).toHaveLength(0);
    expect(h.model.scenes()[0]!.beatId).toBe(null);
  });
});

describe('scene.setBeat', () => {
  it('assigns and clears a scene beat', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'Act One' });
    const beatId = h.model.beats()[0]!.id;
    expect(h.run('scene.setBeat', { scene: sceneId, beatId }).ok).toBe(true);
    expect(h.model.scenes()[0]!.beatId).toBe(beatId);
    expect(h.run('scene.setBeat', { scene: sceneId, beatId: null }).ok).toBe(true);
    expect(h.model.scenes()[0]!.beatId).toBe(null);
  });

  it('refuses a non-scene element and an unknown beat', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'Act One' });
    const beatId = h.model.beats()[0]!.id;
    const action = h.model.scenes()[0]!.elementIds[1]!; // the action line
    expect(h.run('scene.setBeat', { scene: action, beatId }).ok).toBe(false);
    expect(h.run('scene.setBeat', { scene: sceneId, beatId: 'beat_000000000000000000000000ZZ' }).ok).toBe(false);
  });
});

describe('beat persistence', () => {
  it('round-trips a beat, a link and a scene assignment through JSON', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'Setup', body: 'Maya arrives.' });
    h.run('beat.create', { title: 'Turn' });
    const [a, b] = h.model.beats();
    h.run('beat.link', { from: a!.id, to: b!.id, style: 'arrow' });
    h.run('scene.setBeat', { scene: sceneId, beatId: a!.id });

    const json = documentToJSON(h.doc);
    const rebuilt = materializeDocument(json, { preserveIds: true, ids: createSeededIdSource(7) });
    const model2 = openDocument(rebuilt, { ids: createSeededIdSource(7), clock: () => 1, locale: 'en' });
    expect(model2.beats().map((x) => x.title.plain)).toEqual(['Setup', 'Turn']);
    expect(model2.scenes()[0]!.beatId).toBe(a!.id);
    expect(model2.beats()[0]!.id).toBe(a!.id);
  });

  it('reference repair clears a scene beatId pointing at a deleted beat', () => {
    const { h, sceneId } = sceneHarness();
    h.run('beat.create', { title: 'Act One' });
    const beatId = h.model.beats()[0]!.id;
    h.run('scene.setBeat', { scene: sceneId, beatId });
    // Delete the beat RECORD directly (not via beat.delete), leaving a dangling reference.
    h.doc.transact(() => h.doc.getMap('beats').delete(beatId));
    const { issues, repair } = validateDocument(h.doc, { only: ['I10'] });
    expect(issues.some((i) => i.message.includes('beatId dangles'))).toBe(true);
    repair();
    expect(h.model.scenes()[0]!.beatId).toBe(null);
  });
});
