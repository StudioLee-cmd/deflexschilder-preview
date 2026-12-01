// Zelftoets van "André kiest zelf de volgorde van zijn home" (lib/volgorde.js).
//
//   node scripts/volgorde-check.mjs                  de regel (schoon) en het lezen bij elk antwoord van de bron
//   node scripts/volgorde-check.mjs <adres>          ook de home op dat adres: de blokken staan in de volgorde
//                                                    die <adres>/api/volgorde zegt
//
// Groen is exit 0 en "alles groen".
import http from 'node:http';
import { Teller } from './lib-laden.mjs';

const t = new Teller('volgorde-check');

// --- schoon: alleen bekende blokken, elk één keer, de rest achteraan in de standaardvolgorde ---
const eerst = (await import('../lib/volgorde.js')).BLOKKEN.map((b) => b.id);
const { schoon } = await import('../lib/volgorde.js');
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
t.toets(gelijk(schoon([]), eerst), 'een lege keuze geeft de standaardvolgorde');
t.toets(gelijk(schoon(null), eerst), 'geen keuze geeft de standaardvolgorde');
t.toets(schoon(['vacatures', 'allround'])[0] === 'vacatures' && schoon(['vacatures', 'allround'])[1] === 'allround', 'zijn eerste twee staan eerst, in zijn volgorde');
t.toets(schoon(['vacatures', 'allround']).length === eerst.length, 'een blok dat hij niet noemde valt niet weg');
t.toets(gelijk(schoon(['onzin', 'vacatures', 'vacatures', 7]), ['vacatures', ...eerst.filter((x) => x !== 'vacatures')]), 'een onbekend id, een dubbele en geen tekst worden overgeslagen');
t.toets(!schoon(['hero']).includes('hero'), 'de hero is geen blok om te verschuiven');

// --- leesVolgorde: elk antwoord van de bron, ook een kapot of traag antwoord, geeft een hele home ---
const antwoorden = {
  '/goed': [200, JSON.stringify({ home: ['nieuws', 'vacatures'] })],
  '/leeg': [404, '{}'],
  '/kapot': [200, 'geen json'],
  '/vorm': [200, JSON.stringify({ home: 'vacatures' })],
};
const server = http.createServer((req, res) => {
  if (req.url === '/traag') return setTimeout(() => res.end('{}'), 5000);
  const [code, tekst] = antwoorden[req.url] || [500, ''];
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(tekst);
});
await new Promise((ok) => server.listen(0, ok));
const basis = `http://127.0.0.1:${server.address().port}`;
async function lees(pad) {
  process.env.VOLGORDE_BRON = basis + pad;
  const mod = await import(`../lib/volgorde.js?${pad}`);
  return mod.leesVolgorde();
}
const goed = await lees('/goed');
t.toets(goed.gekozen && goed.home[0] === 'nieuws' && goed.home[1] === 'vacatures' && goed.home.length === eerst.length, 'zijn keuze wordt gelezen en aangevuld');
for (const pad of ['/leeg', '/kapot', '/vorm', '/traag', '/weg']) {
  const v = await lees(pad);
  t.toets(!v.gekozen && gelijk(v.home, eerst), `bron ${pad}: de standaardvolgorde, geen fout`);
}
server.close();

// --- de live home op een adres ---
const adres = process.argv[2];
if (adres) {
  const r = await fetch(new URL('/api/volgorde', adres));
  const j = await r.json();
  const ids = j.blokken.map((b) => b.id);
  const home = await fetch(new URL('/', adres)).then((x) => x.text());
  const kop = { allround: 'Allround schilder', bedrijven: 'Vakmensen voor werk dat', verhalen: 'Wie er via ons', vacatures: 'Laatste <span class="accent">vacatures', werkgebied: 'Werkgebied: Noordoost-Nederland', 'twee-kanten': 'twee kanten', over: 'Experts in de schildersbranche', nieuws: 'Laatste nieuws', baan: 'Ben jij op zoek naar een nieuwe baan?' };
  const plek = ids.map((id) => [id, home.indexOf(kop[id], home.indexOf('</h1>'))]).filter(([, p]) => p >= 0);
  t.toets(plek.length >= ids.length - 1, `${adres}: de koppen van de blokken staan op de home (${plek.length} van ${ids.length})`);
  t.toets(plek.every(([, p], i) => i === 0 || p > plek[i - 1][1]), `${adres}: de home toont de blokken in de volgorde van /api/volgorde (${ids.join(', ')})`);
}
t.eind();
