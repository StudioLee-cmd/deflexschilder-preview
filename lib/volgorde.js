// DE VOLGORDE VAN DE HOME, DOOR ANDRÉ ZELF GEKOZEN. André 30-11: "de laatste vacatures, de all round
// schilder naar voren"; Tim: "een oplossing om zelf de volgorde van de pagina altijd te kunnen kiezen".
// Hij zet de blokken onder de hero in zijn eigen volgorde in zijn dashboard (Website > Volgorde van je
// home). Het dashboard bewaart die lijst; deze site leest hem hier, elke vijftien seconden opnieuw, zodat de
// live home volgt zonder nieuwe build (binnen een halve minuut).
//
// Drie dingen die met opzet zo zijn:
//   ① DE SITE BLIJFT DE ENIGE BRON VAN DE BLOKKEN. BLOKKEN hieronder noemt elk blok met de naam die André
//      in zijn dashboard leest; het dashboard leest die lijst hier (app/api/volgorde/route.js), dus een
//      nieuw blok op de home is één regel hier en staat meteen in zijn lijst.
//   ② NOOIT EEN LEGE OF HALVE HOME. Een onbekend id in zijn lijst wordt overgeslagen, een blok dat hij
//      (nog) niet noemde komt achteraan in de standaardvolgorde, en zonder antwoord van het dashboard
//      (te traag, weg, onzin) staat de standaardvolgorde er gewoon.
//   ③ DE HERO STAAT ALTIJD BOVENAAN. Daar staat wie De Flexschilder is en de zoekbalk; dat is geen
//      blok om te verschuiven.
export const BLOKKEN = [
  { id: 'allround', naam: 'Allround schilder voorop' },
  { id: 'bedrijven', naam: 'Voor bedrijven: vakmensen voor werk dat blijft komen' },
  { id: 'verhalen', naam: 'Verhalen: wie er via ons aan het werk is' },
  { id: 'vacatures', naam: 'Laatste vacatures' },
  { id: 'werkgebied', naam: 'Werkgebied met de kaart' },
  { id: 'twee-kanten', naam: 'Eén specialist, twee kanten van het vak' },
  { id: 'over', naam: 'Over De Flexschilder' },
  { id: 'nieuws', naam: 'Laatste nieuws' },
  { id: 'baan', naam: 'Ben jij op zoek naar een nieuwe baan?' },
];
const STANDAARD = BLOKKEN.map((b) => b.id);
const BEKEND = new Set(STANDAARD);

// Waar zijn keuze staat: het ene klantdashboard, zijn eigen plek erop. Een andere bron (een preview van
// het dashboard) zet je met VOLGORDE_BRON in de omgeving van dit project.
export const BRON =
  process.env.VOLGORDE_BRON || 'https://ezida-dashboard.vercel.app/api/volgorde?klant=de-flexschilder';

// Zijn lijst, schoon: alleen bekende ids, elk één keer, de rest achteraan in de standaardvolgorde.
export function schoon(lijst) {
  const gekozen = [];
  for (const id of Array.isArray(lijst) ? lijst : []) {
    if (typeof id === 'string' && BEKEND.has(id) && !gekozen.includes(id)) gekozen.push(id);
  }
  return [...gekozen, ...STANDAARD.filter((id) => !gekozen.includes(id))];
}

// { home: [ids in de volgorde van de pagina], gekozen: true als zijn eigen lijst gelezen is }
export async function leesVolgorde() {
  try {
    const res = await fetch(BRON, {
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(3000),
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return { home: STANDAARD, gekozen: false };
    const j = await res.json();
    const lijst = j && Array.isArray(j.home) ? j.home : null;
    return lijst && lijst.length ? { home: schoon(lijst), gekozen: true } : { home: STANDAARD, gekozen: false };
  } catch {
    return { home: STANDAARD, gekozen: false };
  }
}
