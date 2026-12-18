// Oberflächentest im echten Browser (Playwright/Chromium). Mit Argument "screenshots" werden Bilder gespeichert.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const shots = process.argv[2] === 'screenshots';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };

(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  const check = (ok, msg) => { if (!ok) { console.error('FEHLER: ' + msg); process.exitCode = 1; } else console.log('ok - ' + msg); };
  try {
    for (const vp of [{ name: 'desktop', width: 1280, height: 860 }, { name: 'iphone', width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      await page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(root, 'icon.png')) }));
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(url);
      check(await page.locator('#map text', { hasText: 'Berlin' }).count() > 0, `${vp.name}: Karte mit Städten`);
      await page.click('#btnFast');
      await page.waitForSelector('#side table');
      const total = await page.locator('#kpis .kpi b').first().textContent();
      check(/€/.test(total) && !/^0 €$/.test(total), `${vp.name}: Ergebnis zeigt Schaden (${total})`);
      check(await page.locator('#side table tr').count() >= 8, `${vp.name}: Tabelle je Betrugsart`);
      if (shots) await page.screenshot({ path: `screenshots/${vp.name}-ergebnis.png`, fullPage: true });
      // Abspielen: nach kurzer Zeit muss ein Bus unterwegs oder die Uhr weitergelaufen sein
      await page.fill('#speed', '70'); await page.dispatchEvent('#speed', 'input');
      await page.click('#btnPlay');
      await page.waitForTimeout(1500);
      await page.click('#btnPlay');
      const clock = await page.locator('#clock').textContent();
      check(/Woche/.test(clock), `${vp.name}: Uhr läuft (${clock})`);
      if (shots) await page.screenshot({ path: `screenshots/${vp.name}-abspielen.png`, fullPage: true });
      // Annahmen ändern: Aufdeckung Kindergeld auf 100 %
      await page.click('.tabs button[data-tab=params]');
      await page.fill('input[data-f=kg][data-fk=detect]', '100');
      await page.dispatchEvent('input[data-f=kg][data-fk=detect]', 'change');
      check(JSON.parse(await page.evaluate(() => localStorage.getItem('fraudsimulator-annahmen'))).frauds.find(f => f.id === 'kg').detect === 100, `${vp.name}: Annahmen werden gespeichert`);
      if (shots) await page.screenshot({ path: `screenshots/${vp.name}-annahmen.png`, fullPage: true });
      await page.click('#btnDefaults');
      await page.close();
    }
    // Anpassung an die Bildschirmgröße: nichts ragt seitlich heraus, die Karte ist sichtbar, ab 900 px füllt die App den Bildschirm
    for (const [n, w, h] of [['Handy', 360, 740], ['Handy quer', 844, 390], ['Tablet', 820, 1180], ['Laptop', 1366, 768], ['großer Monitor', 2560, 1440]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(root, 'icon.png')) }));
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url);
      await page.click('#btnFast'); await page.waitForSelector('#side table');
      const m = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        map: document.querySelector('#mapBox').getBoundingClientRect(),
        tables: [...document.querySelectorAll('#side table')].map(t => t.scrollWidth + '/' + t.parentElement.clientWidth),
      }));
      check(m.sw <= w, `${n}: keine seitliche Verschiebung (${m.sw} px)`);
      check(m.map.height >= 200 && m.map.width >= Math.min(w - 40, 300), `${n}: Karte sichtbar (${Math.round(m.map.width)}×${Math.round(m.map.height)})`);
      check(m.tables.every(x => { const [a, b] = x.split('/').map(Number); return a <= b + 1; }), `${n}: Tabellen passen in die Seitenleiste (${m.tables.join(', ')})`);
      if (w >= 900) check(m.sh <= h, `${n}: füllt den Bildschirm ohne Scrollen der Seite`);
      if (shots) await page.screenshot({ path: `screenshots/groesse-${n.replace(/ /g, '-')}.png` });
      await page.close();
    }
    check(errors.length === 0, 'keine Fehler in der Konsole' + (errors.length ? ': ' + errors.join(' | ') : ''));
  } finally { await browser.close(); server.close(); }
})();
