import { randomUUID } from 'node:crypto';

export const kandidaatClient = 'deflexschilder';
const kolommen = 'id,client_slug,formulier,naam,telefoon,email,onderwerp,bericht,payload,consent_contact,consent_versie';
// Brevo also documents an older 15-minute window. Leave room for the request to finish.
const herhaalVenster = 14 * 60_000;
const leaseMillis = 15_000;

export function kandidaatLedger(config) {
  async function vraag(query, opties = {}) {
    const res = await fetch(`${config.ledger}?${new URLSearchParams(query)}`, {
      ...opties,
      headers: {
        apikey: config.ledgerKey,
        Authorization: `Bearer ${config.ledgerKey}`,
        ...opties.headers,
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error('ledger');
    const rijen = await res.json();
    if (!Array.isArray(rijen) || rijen.length > 1) throw new Error('ledger');
    return rijen[0];
  }

  function rijQuery(id) {
    return { id: `eq.${id}`, client_slug: `eq.${kandidaatClient}`, select: kolommen };
  }

  return {
    lees(id) {
      return vraag(rijQuery(id));
    },
    bewaar(rij) {
      return vraag({ on_conflict: 'id', select: kolommen }, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates,return=representation',
        },
        body: JSON.stringify(rij),
      });
    },
    leesOpenKlantmelding(rij) {
      return vraag({
        id: `neq.${rij.id}`, client_slug: `eq.${kandidaatClient}`, select: kolommen,
        formulier: 'in.(sollicitatie,inschrijving)', consent_contact: 'eq.true',
        'payload->>test': `eq.${rij.payload.test === true}`,
        'payload->mail->klant->>sleutel': 'not.is.null',
        'payload->mail->klant->>verstuurd': 'is.null',
        order: 'payload->mail->klant->laatstePoging.asc.nullsfirst,id.asc',
        limit: '1',
      });
    },
    schrijfMail(rij, mail) {
      return vraag({ ...rijQuery(rij.id), 'payload->mail->>versie': `eq.${rij.payload.mail.versie}` }, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ payload: { ...rij.payload, mail: { ...mail, versie: randomUUID() } } }),
      });
    },
  };
}

export function kandidaatMeldingen(email) {
  return {
    versie: randomUUID(),
    klant: { sleutel: randomUUID() },
    ...(email ? { bevestiging: { sleutel: randomUUID() } } : {}),
  };
}

function staatOpen(melding) {
  return Boolean(melding?.sleutel && !melding.verstuurd);
}

function buitenVenster(melding, nu) {
  return melding?.sinds && nu - melding.sinds >= herhaalVenster;
}

function kanBevestigen(melding, nu) {
  return staatOpen(melding) && !buitenVenster(melding, nu);
}

function ontvangst(rij) {
  const { klant, bevestiging } = rij?.payload?.mail || {};
  return {
    ontvangen: true,
    klant: klant?.verstuurd === true,
    bevestiging: bevestiging?.verstuurd === true,
    opnieuw: staatOpen(klant) || kanBevestigen(bevestiging, Date.now()),
  };
}

export async function herstelOpenKlantmelding(config, ledger, rij) {
  try {
    const open = await ledger.leesOpenKlantmelding(rij);
    if (open) await meldKandidaat(config, ledger, open, { alleenKlant: true });
  } catch {
    // The next submission or an explicit retry can pick up the same row.
    console.error('[kandidaten] openstaande klantmelding niet bevestigd');
  }
}

export async function verwerkKlantcontrole(config, ledger, rij, { versie, controle }) {
  const mail = rij.payload?.mail;
  const nu = Date.now();
  if (!mail || mail.versie !== versie || mail.bezetTot > nu ||
      !staatOpen(mail.klant) || !buitenVenster(mail.klant, nu)) return null;

  const klant = { ...mail.klant };
  if (controle === 'aanvaard') klant.verstuurd = true;
  else delete klant.sinds;
  const bijgewerkt = await ledger.schrijfMail(rij, { ...mail, klant });
  if (!bijgewerkt) return null;
  return controle === 'aanvaard' ? ontvangst(bijgewerkt)
    : meldKandidaat(config, ledger, bijgewerkt, { alleenKlant: true });
}

export async function meldKandidaat(config, ledger, rij, { alleenKlant = false } = {}) {
  const mail = rij.payload?.mail;
  const nu = Date.now();
  // Older rows carry no evidence of what the former one-shot notifier sent.
  if (!mail || mail.bezetTot > nu) return ontvangst(rij);

  const rollen = [];
  if (staatOpen(mail.klant)) rollen.push('klant');
  if (!alleenKlant && kanBevestigen(mail.bevestiging, nu)) rollen.push('bevestiging');
  if (!rollen.length) return ontvangst(rij);
  const hercontroleKlantSinds = rollen.includes('klant') && buitenVenster(mail.klant, nu)
    ? mail.klant.sinds : undefined;
  const poging = { ...mail, bezetTot: nu + leaseMillis };
  const sleutels = {};
  for (const rol of rollen) {
    poging[rol] = { ...mail[rol], sinds: mail[rol].sinds || nu };
    sleutels[rol] = mail[rol].sleutel;
  }
  if (sleutels.klant) {
    poging.klant.laatstePoging = nu;
    // Once claimed, an interruption can leave this attempt uncertain.
    delete poging.klant.nietBereikt;
  }
  const hercontroleKlant = hercontroleKlantSinds
    ? {
      sleutel: sleutels.klant,
      sinds: hercontroleKlantSinds,
      nietBereikt: mail.klant.nietBereikt === true ? true : undefined,
    } : undefined;
  // An older deployed notifier must never interpret a history check as a send.
  if (hercontroleKlant) delete sleutels.klant;

  let claim;
  try {
    claim = await ledger.schrijfMail(rij, poging);
    if (!claim) return ontvangst(await ledger.lees(rij.id) || rij);
  } catch {
    return ontvangst(rij);
  }

  let res, resultaat;
  let nietVerbonden = false;
  try {
    res = await fetch(config.webhook, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; kandidaat-formulier/1.0)',
        'X-Kandidaten-Token': config.webhookToken,
      },
      body: JSON.stringify({
        id: rij.id, client_slug: rij.client_slug, formulier: rij.formulier,
        naam: rij.naam, telefoon: rij.telefoon, email: rij.email, bericht: rij.bericht,
        onderwerp: rij.payload.mailOnderwerp, test: rij.payload.test === true,
        consent_contact: rij.consent_contact, meldingen: sleutels, hercontroleKlant,
      }),
      signal: AbortSignal.timeout(9500),
    });
    if (res.ok) resultaat = await res.json();
  } catch (error) {
    nietVerbonden = !res && error?.cause?.code === 'ECONNREFUSED';
    console.error('[kandidaten] melding niet bevestigd', rij.id);
  }

  // Keep proof only when neither this attempt nor an earlier one could
  // have reached the provider. A generic HTTP error is still uncertain.
  const controleZonderVerzending = resultaat?.klant === null && resultaat.klantNietAangeroepen === true;
  if (rollen.includes('klant') && (!mail.klant.sinds || mail.klant.nietBereikt === true) &&
      (nietVerbonden || controleZonderVerzending)) {
    poging.klant.nietBereikt = true;
  }

  for (const rol of rollen) {
    if (resultaat?.[rol] === true) poging[rol] = { ...poging[rol], verstuurd: true };
    // A rejection clears a first attempt or a client attempt made after a
    // completed history lookup found no earlier acceptance.
    if (resultaat?.[rol] === false && (!mail[rol].sinds ||
        (rol === 'klant' && hercontroleKlantSinds && resultaat.klantGecontroleerd === true))) {
      delete poging[rol].sinds;
    }
  }
  delete poging.bezetTot;
  try {
    await ledger.schrijfMail(claim, poging);
  } catch {
    // The durable claim and the same provider keys survive a lost write response.
    console.error('[kandidaten] status van melding niet bevestigd', rij.id);
  }
  return ontvangst({ payload: { mail: poging } });
}
