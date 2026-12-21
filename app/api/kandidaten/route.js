import { getAtsAdapter } from '@/lib/ats';
import { KANDIDATEN } from '@/lib/kandidaten';
import { kandidaatRoute } from '@/lib/kandidaten-server';
import { ORGANISATIE } from '@/lib/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fout = (error, status) => Response.json({ error }, { status });
const kort = (s, n) => typeof s === 'string' ? s.trim().slice(0, n) : '';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request) {
  const config = kandidaatRoute();
  if (!config) return fout('onbeschikbaar', 503);
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
      request.headers.get('sec-fetch-site') === 'cross-site') return fout('ongeldige aanvraag', 415);

  const raw = await request.text();
  if (raw.length > 12000) return fout('ongeldige aanvraag', 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return fout('ongeldige aanvraag', 400);
  }
  if (!body || !Object.hasOwn(KANDIDATEN, body.formulier) || !uuid.test(body.id) || kort(body.website, 200)) {
    return fout('ongeldige aanvraag', 400);
  }

  const formulier = body.formulier;
  const profiel = KANDIDATEN[formulier];
  if (body.consent_contact !== true || body.consent_versie !== profiel.versie) {
    return fout('toestemming', 400);
  }

  const sollicitatie = formulier === 'sollicitatie';
  const naam = kort(body.naam, 120);
  const telefoon = kort(body.telefoon, 40);
  const email = kort(body.email, 160);
  const woonplaats = sollicitatie ? '' : kort(body.woonplaats, 80);
  const vak = sollicitatie ? '' : kort(body.vak, 120);
  if (!naam || !telefoon || (!sollicitatie && (!woonplaats || !vak))) return fout('verplichte velden', 400);
  if (email && !/^[^@\s,;<>]+@[^@\s,;<>.]+(?:\.[^@\s,;<>.]+)+$/.test(email)) return fout('e-mailadres', 400);

  const vacature = sollicitatie
    ? (await getAtsAdapter().getVacatures()).find(v => v.slug === body.vacature && !v.demo && !v.voorbeeld)
    : null;
  if (sollicitatie && !vacature) return fout('vacature', 409);
  const vacatureNaam = vacature ? `${vacature.titel} · ${vacature.plaats}`.replace(/\s+/g, ' ').trim() : '';
  const onderwerp = vacature ? `Sollicitatie · ${vacatureNaam}` : 'Inschrijving als schilder';
  const bericht = kort(body.bericht, 1500);
  const overzicht = vacature
    ? [`Vacature: ${vacatureNaam}`, `Referentie: ${vacature.slug}`, bericht]
    : [`Woonplaats: ${woonplaats}`, `Soort schilder: ${vak}`, bericht];
  const rij = {
    id: body.id,
    client_slug: 'deflexschilder',
    domein: new URL(ORGANISATIE.url).hostname.replace(/^www\./, ''),
    formulier,
    naam,
    telefoon,
    email: email || null,
    onderwerp: onderwerp.slice(0, 80),
    bericht: overzicht.filter(Boolean).join('\n').slice(0, 2000),
    payload: vacature
      ? { vacature_slug: vacature.slug, vacature_titel: vacature.titel, vacature_plaats: vacature.plaats }
      : { woonplaats, vak },
    bron: 'website',
    consent_contact: true,
    consent_promotie: false,
    consent_moment: new Date().toISOString(),
    consent_versie: profiel.versie,
    consent_tekst: { contact: profiel.toestemming },
  };

  const ledgerHeaders = { apikey: config.ledgerKey, Authorization: `Bearer ${config.ledgerKey}` };
  let nieuw;
  try {
    const res = await fetch(`${config.ledger}?on_conflict=id&select=id`, {
      method: 'POST',
      headers: {
        ...ledgerHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation',
      },
      body: JSON.stringify(rij),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) throw new Error('ledger');
    const opgeslagen = await res.json();
    if (!Array.isArray(opgeslagen) || opgeslagen.some(r => r.id !== rij.id)) throw new Error('ledger');
    nieuw = opgeslagen.length === 1;
    if (!nieuw) {
      // A retry can only acknowledge the same submission, never another row with the same id.
      const query = new URLSearchParams({ id: `eq.${rij.id}`, client_slug: `eq.${rij.client_slug}`,
        select: 'formulier,naam,telefoon,email,bericht,consent_versie' });
      const readback = await fetch(`${config.ledger}?${query}`, {
        headers: ledgerHeaders, signal: AbortSignal.timeout(2500),
      });
      if (!readback.ok) throw new Error('ledger');
      const [original] = await readback.json();
      if (!original || !Object.keys(original).every(key => original[key] === rij[key])) {
        return fout('ontvangst', 409);
      }
    }
  } catch {
    console.error('[kandidaten] ontvangst in ledger niet bevestigd');
    return fout('ontvangst', 502);
  }

  // Een herhaalde POST heeft dezelfde sleutel. Alleen de schrijver van de rij vraagt om mail.
  let bevestiging = false;
  if (nieuw) {
    try {
      const res = await fetch(config.webhook, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; kandidaat-formulier/1.0)',
          'X-Kandidaten-Token': config.webhookToken,
        },
        body: JSON.stringify({ ...rij, onderwerp: onderwerp.slice(0, 240) }),
        signal: AbortSignal.timeout(9500),
      });
      const melding = res.ok ? await res.json() : {};
      if (melding.klant !== true) console.error('[kandidaten] klantmelding niet bevestigd', rij.id);
      bevestiging = Boolean(email && melding.bevestiging === true);
      if (email && !bevestiging) console.error('[kandidaten] ontvangstmail niet bevestigd', rij.id);
    } catch {
      console.error('[kandidaten] meldrail niet bevestigd', rij.id);
    }
  }

  return Response.json({ ontvangen: true, bevestiging });
}
