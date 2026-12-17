// Tests für Engine-Ergänzung (feste Abfahrten) und das Roundtrip-Modell
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');
const M = require('../model.js');
const { D, H, W } = M;

test('Modell ist gültig und enthält alle Städte und Betrugsarten', () => {
  const m = M.build({});
  assert.deepStrictEqual(E.validate(m), []);
  for (const c of M.CITIES) for (const f of M.FRAUDS) assert.ok(m.objects.some(o => o.id === `${c.id}_${f.id}`), `${c.id}_${f.id} fehlt`);
  assert.strictEqual(M.FRAUDS.length, 6);
});

test('Ein Bus je Woche mit der eingestellten Zahl an Personen, erster Bus zur Abfahrtszeit', () => {
  const r = M.createRun({ weeks: 4, busSize: 30 }, 1);
  r.sim.runUntil(10 * H - 1);
  assert.strictEqual(r.stats.persons, 0);
  r.sim.runUntil(10 * H);
  assert.strictEqual(r.stats.persons, 30);
  r.sim.runUntil(Infinity);
  assert.strictEqual(r.stats.persons, 4 * 30);
});

test('Weiterfahrt nur zur festen Abfahrtszeit', () => {
  const moves = [];
  const m = M.build({ weeks: 3 });
  const sim = new E.Simulation(m, { duration: m.settings.duration, calendar: m.settings.calendar, onMove: (f, t) => { if (f === 'm_ab') moves.push(sim.t); } });
  sim.run();
  assert.ok(moves.length > 0);
  for (const t of moves) assert.strictEqual(t % W, 6 * D + 20 * H, 'Abfahrt nicht am Sonntag 20 Uhr');
});

test('Schaden ergibt sich aus Fällen × Euro je Fall', () => {
  const r = M.createRun({ weeks: 8 }, 3); r.sim.runUntil(Infinity);
  const p = M.defaults();
  let sum = 0;
  for (const f of M.FRAUDS) sum += r.stats.byFraud[f.id].cases * p.frauds.find(x => x.id === f.id).euro;
  assert.strictEqual(r.stats.money, sum);
  assert.ok(r.stats.money > 0);
  const cities = Object.values(r.stats.byCity).reduce((s, c) => s + c.money, 0);
  assert.strictEqual(cities, r.stats.money);
});

test('Mehr Aufdeckung bedeutet weniger Schaden', () => {
  const lo = M.evaluate({ weeks: 8, runs: 5 });
  const hi = M.evaluate({ weeks: 8, runs: 5, frauds: M.FRAUDS.map(f => ({ id: f.id, share: f.share, euro: f.euro, detect: 40 })) });
  assert.ok(hi.money.mean < lo.money.mean);
  assert.ok(hi.detected.mean > lo.detected.mean);
});

test('Ohne Aufdeckung fällt niemand auf; ohne Berlin kommt dort niemand an', () => {
  const none = M.evaluate({ weeks: 6, runs: 2, frauds: M.FRAUDS.map(f => ({ id: f.id, share: f.share, euro: f.euro, detect: 0 })) });
  assert.strictEqual(none.detected.mean, 0);
  const noB = M.evaluate({ weeks: 6, runs: 2, cities: [{ id: 'm', on: true }, { id: 'b', on: false }, { id: 'd', on: true }] });
  assert.strictEqual(noB.byCity.b.arrived.mean, 0);
  assert.ok(noB.byCity.d.arrived.mean > 0);
});

test('Gleicher Seed, gleiches Ergebnis', () => {
  const a = M.evaluate({ weeks: 5, runs: 3 }), b = M.evaluate({ weeks: 5, runs: 3 });
  assert.deepStrictEqual(a.money, b.money);
});
