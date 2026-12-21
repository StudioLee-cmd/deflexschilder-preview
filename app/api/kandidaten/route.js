import { timingSafeEqual } from 'node:crypto';
import {
  herstelOpenKlantmelding, kandidaatClient, kandidaatLedger, kandidaatMeldingen,
  meldKandidaat, verwerkKlantcontrole,
} from '@/lib/kandidaten-mail';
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
  if (!body || !Object.hasOwn(KANDIDATEN, body.formulier) || typeof body.id !== 'string' || !uuid.test(body.id) || kort(body.website, 200)) {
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

  const ledger = kandidaatLedger(config);
  const bericht = kort(body.bericht, 1500);
  const overzicht = vacature => vacature
    ? [`Vacature: ${vacature.naam}`, `Referentie: ${vacature.slug}`, bericht]
    : [`Woonplaats: ${woonplaats}`, `Soort schilder: ${vak}`, bericht];
  const tekst = vacature => overzicht(vacature).filter(Boolean).join('\n').slice(0, 2000);

  let opgeslagen;
  let nieuw = false;
  try {
    opgeslagen = await ledger.lees(body.id);
    if (!opgeslagen) {
      const vacature = sollicitatie
        ? (await getAtsAdapter().getVacatures()).find(v => v.slug === body.vacature && !v.demo && !v.voorbeeld)
        : null;
      if (sollicitatie && !vacature) return fout('vacature', 409);
      const vacatureNaam = vacature ? vacatureLabel(vacature.titel, vacature.plaats) : '';
      const onderwerp = vacature ? `Sollicitatie · ${vacatureNaam}` : 'Inschrijving als schilder';
      const test = Boolean(email ? email.toLowerCase() === config.testEmail
        : config.testPhone && telefoon.replace(/\D/g, '') === config.testPhone);
      const rij = {
        id: body.id, client_slug: kandidaatClient,
        domein: new URL(ORGANISATIE.url).hostname.replace(/^www\./, ''),
        formulier, naam, telefoon, email: email || null,
        onderwerp: (test ? `Test · ${onderwerp}` : onderwerp).slice(0, 80),
        bericht: tekst(vacature && { naam: vacatureNaam, slug: vacature.slug }),
        payload: {
          ...(vacature
            ? { vacature_slug: vacature.slug, vacature_titel: vacature.titel, vacature_plaats: vacature.plaats }
            : { woonplaats, vak }),
          test, mailOnderwerp: onderwerp.slice(0, 240), mail: kandidaatMeldingen(email),
        },
        bron: 'website',
        consent_contact: true, consent_promotie: false,
        consent_moment: new Date().toISOString(),
        consent_versie: profiel.versie,
        consent_tekst: { contact: profiel.toestemming },
      };
      try {
        opgeslagen = await ledger.bewaar(rij);
      } catch {
        // The ledger may have committed even if the request or its reply failed.
      }
      opgeslagen ||= await ledger.lees(body.id);
      nieuw = Boolean(opgeslagen);
    }
    if (!opgeslagen) return fout('ontvangst', 502);
  } catch {
    console.error('[kandidaten] ontvangst in ledger niet bevestigd');
    return fout('ontvangst', 502);
  }

  const p = opgeslagen.payload;
  const vacature = sollicitatie && p?.vacature_slug
    ? { slug: p.vacature_slug, naam: vacatureLabel(p.vacature_titel, p.vacature_plaats) }
    : null;
  if (opgeslagen.formulier !== formulier || opgeslagen.naam !== naam || opgeslagen.telefoon !== telefoon ||
      opgeslagen.email !== (email || null) || opgeslagen.consent_contact !== true ||
      opgeslagen.consent_versie !== profiel.versie || opgeslagen.bericht !== tekst(vacature) ||
      (sollicitatie ? vacature?.slug !== body.vacature : p?.woonplaats !== woonplaats || p?.vak !== vak)) {
    return fout('ontvangst', 409);
  }

  const [ontvangst] = await Promise.all([
    meldKandidaat(config, ledger, opgeslagen),
    nieuw ? herstelOpenKlantmelding(config, ledger, opgeslagen) : undefined,
  ]);
  return Response.json(ontvangst);
}

function vacatureLabel(titel, plaats) {
  return `${titel} · ${plaats}`.replace(/\s+/g, ' ').trim();
}

export async function PUT(request) {
  const config = kandidaatRoute();
  if (!config) return fout('onbeschikbaar', 503);
  // A release operator can replay a stored row without the applicant or their fields.
  const aangeboden = Buffer.from(request.headers.get('X-Kandidaten-Token') || '');
  const verwacht = Buffer.from(config.webhookToken);
  if (aangeboden.length !== verwacht.length || !timingSafeEqual(aangeboden, verwacht)) return fout('onbevoegd', 401);
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  if (!id || !uuid.test(id)) return fout('ongeldige aanvraag', 400);
  const controle = params.get('klant');
  const versie = params.get('versie');
  if (controle !== null && (!['aanvaard', 'niet-verstuurd'].includes(controle) || !uuid.test(versie || ''))) {
    return fout('ongeldige aanvraag', 400);
  }
  const ledger = kandidaatLedger(config);
  try {
    const rij = await ledger.lees(id);
    if (!rij || !Object.hasOwn(KANDIDATEN, rij.formulier) || rij.consent_contact !== true) {
      return fout('ontvangst', 404);
    }
    if (controle !== null) {
      const ontvangst = await verwerkKlantcontrole(config, ledger, rij, { versie, controle });
      return ontvangst ? Response.json(ontvangst) : fout('status gewijzigd', 409);
    }
    return Response.json(await meldKandidaat(config, ledger, rij));
  } catch {
    return fout('ontvangst', 502);
  }
}
