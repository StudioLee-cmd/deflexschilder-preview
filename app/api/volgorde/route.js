import { NextResponse } from 'next/server';
import { BLOKKEN, leesVolgorde } from '@/lib/volgorde';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * De blokken van de home, voor André's dashboard (Website > Volgorde van je home): welke er zijn, met de naam die hij
 * leest, in de volgorde van zijn keuze zoals de site die nu leest (blokken), en de volgorde die de live home op dit
 * moment echt toont (toont: de data-blok-merken in de HTML van /, van boven naar beneden). Het dashboard zegt pas
 * "Live" als toont zijn bewaarde volgorde volgt, dus nooit eerder dan de pagina zelf (de home wordt elke 15 s opnieuw
 * opgebouwd; een eerder antwoord las alleen zijn keuze en zei te vroeg Live).
 *
 * Bewust open en zonder sleutel: alleen de namen van blokken die iedereen op de home ziet, geen vacature, geen persoon
 * en geen bedrag (de vacaturelijst zelf blijft achter zijn eigen sleutel, app/api/vacatures/route.js). Elk
 * dashboard-adres mag hem lezen (CORS *); schrijven kan hier niet.
 */
export async function GET(request) {
  const v = await leesVolgorde();
  const naam = Object.fromEntries(BLOKKEN.map((b) => [b.id, b.naam]));
  let toont = null;
  try {
    const html = await fetch(new URL('/', request.url), { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : ''));
    const gezien = [...html.matchAll(/data-blok="([a-z0-9-]+)"/g)].map((m) => m[1]);
    toont = gezien.length ? gezien : null;
  } catch {
    toont = null;
  }
  return NextResponse.json(
    { ok: true, gekozen: v.gekozen, blokken: v.home.map((id) => ({ id, naam: naam[id] })), toont },
    { headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }
  );
}
