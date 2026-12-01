import { NextResponse } from 'next/server';
import { BLOKKEN, leesVolgorde } from '@/lib/volgorde';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * De blokken van de home en de volgorde waarin deze site ze nu toont, voor André's dashboard
 * (Website > Volgorde van je home). Het dashboard leest hier welke blokken er zijn, met hun naam, en
 * leest na zijn keuze terug dat de site die volgorde ook echt aanhoudt.
 *
 * Bewust open en zonder sleutel: het zijn alleen de namen van de blokken die iedereen op de home ziet,
 * geen vacature, geen persoon en geen bedrag (de vacaturelijst zelf blijft achter zijn eigen sleutel,
 * app/api/vacatures/route.js). Elk ander dashboard-adres mag hem lezen (CORS *); schrijven kan hier niet.
 */
export async function GET() {
  const v = await leesVolgorde();
  const naam = Object.fromEntries(BLOKKEN.map((b) => [b.id, b.naam]));
  return NextResponse.json(
    { ok: true, gekozen: v.gekozen, blokken: v.home.map((id) => ({ id, naam: naam[id] })) },
    { headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }
  );
}
