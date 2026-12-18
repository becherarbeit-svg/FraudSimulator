// FraudSimulator: Modell „Betrugs-Roundtrip“ (läuft im Browser und in Node)
// Aus den Parametern entsteht ein Modell für die Simulations-Engine; ausgewertet wird über die Bewegungen der Personen.
(function (global) {
  'use strict';
  const E = typeof SimEngine !== 'undefined' ? SimEngine : require('./engine.js');
  const H = 60, D = 1440, W = 7 * D;
  const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

  // Die sechs Betrugsarten. Alle Zahlen sind Annahmen zum Ausprobieren, keine amtlichen Werte.
  // share: Anteil der Ankommenden in einer Stadt (%), euro: Ertrag je erfolgreichem Fall, detect: Anteil, der auffällt (%),
  // dauer: Aufenthalt an der Anlaufstelle in Stunden (min, üblich, max), stelle: wo es passiert, office: nur zu Bürozeiten
  const FRAUDS = [
    { id: 'sa', name: 'Schwarzarbeit', stelle: 'Baustelle', icon: '🏗️', share: 35, euro: 1500, detect: 5, dauer: [72, 96, 120], office: false,
      desc: 'Arbeit auf Baustellen ohne Anmeldung, oft mit kurzer Scheinanstellung.' },
    { id: 'al', name: 'Arbeitslosmeldung', stelle: 'Arbeitsagentur', icon: '🏢', share: 50, euro: 1200, detect: 8, dauer: [0.5, 1, 2], office: true, after: 'sa',
      desc: 'Nach der kurzen Anstellung (On-off) folgt die Arbeitslosmeldung. „Anteil“ meint hier: Anteil der Personen von der Baustelle.' },
    { id: 'kg', name: 'Kindergeld', stelle: 'Familienkasse', icon: '👪', share: 20, euro: 3000, detect: 10, dauer: [0.75, 1.5, 3], office: true,
      desc: 'Kindergeld-Antrag mit gefälschten Geburtsurkunden.' },
    { id: 'am', name: 'Arzneimittel', stelle: 'Arztpraxis', icon: '💊', share: 15, euro: 800, detect: 4, dauer: [1, 2, 4], office: true,
      desc: 'Verschreibungen werden erschlichen, die Medikamente illegal weiterverkauft.' },
    { id: 'rh', name: 'Reha-Hilfsmittel', stelle: 'Sanitätshaus', icon: '🦽', share: 10, euro: 1000, detect: 4, dauer: [1, 2, 4], office: true,
      desc: 'Hilfsmittel auf Rezept, die anschließend verkauft werden.' },
    { id: 'di', name: 'Diebstahl', stelle: 'Geschäfte', icon: '🛒', share: 20, euro: 400, detect: 10, dauer: [24, 48, 72], office: false,
      desc: 'Ladendiebstahl; die Ware wird weiterverkauft.' },
  ];

  // Orte (Breite, Länge) und Entfernungen der Busstrecken in km
  const HOME = { id: 'ro', name: 'Rumänien', lat: 45.79, lon: 24.15 };
  const CITIES = [
    { id: 'm', name: 'München', lat: 48.137, lon: 11.575 },
    { id: 'b', name: 'Berlin', lat: 52.52, lon: 13.405 },
    { id: 'd', name: 'Düsseldorf', lat: 51.227, lon: 6.773 },
  ];
  const KM = { 'ro-m': 1300, 'm-b': 585, 'b-d': 560, 'd-ro': 1950, 'ro-b': 1550, 'ro-d': 1900, 'm-d': 615, 'b-m': 585, 'd-m': 615, 'd-b': 560, 'm-ro': 1300, 'b-ro': 1550 };
  const km = (a, b) => KM[a + '-' + b] || KM[b + '-' + a] || 1000;

  function defaults() {
    return {
      weeks: 13,            // Simulationsdauer in Wochen
      busSize: 40,          // Personen je Bus
      busEvery: 1,          // alle n Wochen ein Bus
      busDay: 0, busHour: 10,          // Abfahrt in Rumänien (0 = Montag)
      departDay: 6, departHour: 20,    // Weiterfahrt aus jeder Stadt (6 = Sonntag)
      kmh: 65,
      cities: CITIES.map(c => ({ id: c.id, on: true })),
      investigators: 2,     // Ermittler je Stadt
      frauds: FRAUDS.map(f => ({ id: f.id, share: f.share, euro: f.euro, detect: f.detect })),
      runs: 10, seed: 1,
    };
  }

  const fraudDef = id => FRAUDS.find(f => f.id === id);
  const param = (p, id) => ({ ...fraudDef(id), ...(p.frauds.find(f => f.id === id) || {}) });
  const activeCities = p => CITIES.filter(c => (p.cities.find(x => x.id === c.id) || { on: true }).on !== false);

  // Baut das Engine-Modell. Knoten-IDs: <stadt>_an (Ankunft), <stadt>_<betrug>, <stadt>_er (Ermittlung), <stadt>_ab (Abfahrt)
  function build(p) {
    p = { ...defaults(), ...p };
    const cities = activeCities(p);
    const objects = [], links = [];
    const L = (from, to, weight = 100, extra = {}) => links.push({ from, to, weight, ...extra });
    const bus = (a, b) => ({ mode: 'bus', meters: km(a, b) * 1000, kmh: p.kmh, load: 60, vary: 10 });
    objects.push({ id: 'ro', type: 'source', name: 'Abfahrt Rumänien', dist: { type: 'fest', a: (p.busEvery || 1) * W },
      batch: p.busSize, routing: 'erste', product: 'person', first: p.busDay * D + p.busHour * H });
    objects.push({ id: 'heim', type: 'sink', name: 'Rückkehr Rumänien' });
    objects.push({ id: 'verf', type: 'sink', name: 'Verfahren eingeleitet' });
    const frauds = FRAUDS.map(f => param(p, f.id));
    const first = frauds.filter(f => !f.after);
    for (const c of cities) {
      const id = s => c.id + '_' + s;
      objects.push({ id: id('an'), type: 'queue', name: 'Ankunft ' + c.name, routing: 'prozent', city: c.id });
      objects.push({ id: id('ab'), type: 'queue', name: 'Abfahrt ' + c.name, routing: 'erste', city: c.id,
        depart: { every: W, at: p.departDay * D + p.departHour * H } });
      objects.push({ id: id('er'), type: 'activity', name: 'Ermittlung ' + c.name, servers: Math.max(1, p.investigators | 0),
        dist: { type: 'dreieck', a: 2 * H, b: 4 * H, c: 8 * H }, worker: 'mensch', routing: 'erste', city: c.id });
      L(id('er'), 'verf');
      for (const f of frauds) {
        const [a, b, cc] = f.dauer;
        objects.push({ id: id(f.id), type: 'activity', name: f.stelle + ' ' + c.name, fraud: f.id, city: c.id,
          servers: f.office ? 3 : 500, worker: f.office ? 'mensch' : 'extern', routing: 'prozent',
          dist: { type: 'dreieck', a: a * H, b: b * H, c: cc * H } });
      }
      // Wer kommt, sucht sich eine Anlaufstelle (Anteile werden auf 100 % gerechnet)
      for (const f of first) L(id('an'), id(f.id), Math.max(0, +f.share || 0));
      for (const f of frauds) {
        const det = Math.min(100, Math.max(0, +f.detect || 0));
        const next = frauds.filter(g => g.after === f.id);
        const follow = next.reduce((s, g) => s + Math.max(0, +g.share || 0), 0) * (100 - det) / 100;
        for (const g of next) L(id(f.id), id(g.id), Math.max(0, +g.share || 0) * (100 - det) / 100);
        L(id(f.id), id('ab'), Math.max(0, 100 - det - follow));
        L(id(f.id), id('er'), det);
      }
    }
    // Busstrecken: Rumänien → Stadt 1 → … → Rumänien
    const stops = ['ro', ...cities.map(c => c.id)];
    for (let i = 0; i < stops.length; i++) {
      const a = stops[i], b = stops[i + 1] || 'ro';
      const from = a === 'ro' ? 'ro' : a + '_ab', to = b === 'ro' ? 'heim' : b + '_an';
      L(from, to, 100, { transport: bus(a, b) });
    }
    return {
      objects, links,
      settings: { duration: p.weeks * W, seed: p.seed, unit: 'Minuten',
        calendar: { on: true, workStart: 8 * H, workEnd: 16 * H, workDays: [1, 1, 1, 1, 1, 0, 0] } },
    };
  }

  // Ein Lauf mit Zählung aller Bewegungen. onStep(sim, stats) wird beim Abspielen genutzt.
  function createRun(p, seed) {
    p = { ...defaults(), ...p };
    const model = build(p);
    const nodes = Object.fromEntries(model.objects.map(o => [o.id, o]));
    const euro = Object.fromEntries(FRAUDS.map(f => [f.id, +param(p, f.id).euro || 0]));
    const st = {
      money: 0, persons: 0, home: 0, detected: 0, cases: 0,
      byFraud: Object.fromEntries(FRAUDS.map(f => [f.id, { cases: 0, money: 0, detected: 0 }])),
      byCity: Object.fromEntries(CITIES.map(c => [c.id, { cases: 0, money: 0, detected: 0, arrived: 0 }])),
      byCityFraud: Object.fromEntries(CITIES.map(c => [c.id, Object.fromEntries(FRAUDS.map(f => [f.id, { cases: 0, money: 0, detected: 0 }]))])),
      series: [],   // je Tag: { day, money, detected, persons }
    };
    const onMove = (from, to, item) => {
      if (from === 'ro') st.persons++;
      const f = nodes[from], t = nodes[to];
      if (t && t.type === 'queue' && /_an$/.test(to)) st.byCity[t.city].arrived++;
      if (to === 'heim') st.home++;
      if (!f || !f.fraud) return;
      const e = euro[f.fraud];
      const all = [st.byFraud[f.fraud], st.byCity[f.city], st.byCityFraud[f.city][f.fraud]];
      if (t && t.type === 'activity' && /_er$/.test(to)) { for (const b of all) b.detected++; st.detected++; return; }
      for (const b of all) { b.cases++; b.money += e; }
      st.cases++; st.money += e;
    };
    const sim = new E.Simulation(model, { duration: model.settings.duration, seed, unit: 'Minuten', calendar: model.settings.calendar, onMove });
    const daily = () => {
      st.series.push({ day: Math.round(sim.t / D), money: st.money, detected: st.detected, persons: st.persons, home: st.home });
      if (sim.t + D <= sim.duration) sim.at(sim.t + D, daily);
    };
    sim.at(0, daily);
    return { sim, stats: st, model };
  }

  // Mehrere Läufe mit verschiedenen Zufallszahlen: Mittelwert sowie kleinster und größter Wert
  function evaluate(p) {
    p = { ...defaults(), ...p };
    const runs = [];
    for (let i = 0; i < Math.max(1, p.runs | 0); i++) {
      const r = createRun(p, (p.seed || 1) + i * 7919);
      r.sim.runUntil(Infinity);
      runs.push(r.stats);
    }
    const agg = pick => {
      const v = runs.map(pick), m = v.reduce((s, x) => s + x, 0) / v.length;
      return { mean: m, min: Math.min(...v), max: Math.max(...v) };
    };
    const out = {
      runs: runs.length,
      money: agg(r => r.money), persons: agg(r => r.persons), detected: agg(r => r.detected),
      cases: agg(r => r.cases), home: agg(r => r.home),
      byFraud: Object.fromEntries(FRAUDS.map(f => [f.id, { money: agg(r => r.byFraud[f.id].money), cases: agg(r => r.byFraud[f.id].cases), detected: agg(r => r.byFraud[f.id].detected) }])),
      byCity: Object.fromEntries(CITIES.map(c => [c.id, { money: agg(r => r.byCity[c.id].money), cases: agg(r => r.byCity[c.id].cases), detected: agg(r => r.byCity[c.id].detected), arrived: agg(r => r.byCity[c.id].arrived) }])),
      byCityFraud: Object.fromEntries(CITIES.map(c => [c.id, Object.fromEntries(FRAUDS.map(f => [f.id, { money: agg(r => r.byCityFraud[c.id][f.id].money), cases: agg(r => r.byCityFraud[c.id][f.id].cases), detected: agg(r => r.byCityFraud[c.id][f.id].detected) }]))])),
      series: runs[0].series.map((s, i) => ({
        day: s.day,
        money: runs.reduce((a, r) => a + (r.series[i] || s).money, 0) / runs.length,
        detected: runs.reduce((a, r) => a + (r.series[i] || s).detected, 0) / runs.length,
        persons: runs.reduce((a, r) => a + (r.series[i] || s).persons, 0) / runs.length,
      })),
    };
    return out;
  }

  const api = { FRAUDS, CITIES, HOME, WEEKDAYS, defaults, build, createRun, evaluate, km, D, H, W };
  global.FraudModel = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
