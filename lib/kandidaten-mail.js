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

function kanVersturen(melding, nu) {
  return melding && !melding.verstuurd && (!melding.sinds || nu - melding.sinds < herhaalVenster);
}

function ontvangst(rij) {
  const { klant, bevestiging } = rij?.payload?.mail || {};
  return {
    ontvangen: true,
    klant: klant?.verstuurd === true,
    bevestiging: bevestiging?.verstuurd === true,
    opnieuw: Boolean(kanVersturen(klant, Date.now()) || kanVersturen(bevestiging, Date.now())),
  };
}

export async function meldKandidaat(config, ledger, rij) {
  const mail = rij.payload?.mail;
  const nu = Date.now();
  // Older rows carry no evidence of what the former one-shot notifier sent.
  if (!mail || mail.bezetTot > nu) return ontvangst(rij);

  const rollen = ['klant', 'bevestiging'].filter(rol => kanVersturen(mail[rol], nu));
  if (!rollen.length) return ontvangst(rij);
  const poging = { ...mail, bezetTot: nu + leaseMillis };
  const sleutels = {};
  for (const rol of rollen) {
    poging[rol] = { ...mail[rol], sinds: mail[rol].sinds || nu };
    sleutels[rol] = mail[rol].sleutel;
  }

  let claim;
  try {
    claim = await ledger.schrijfMail(rij, poging);
    if (!claim) return ontvangst(await ledger.lees(rij.id) || rij);
  } catch {
    return ontvangst(rij);
  }

  let resultaat;
  try {
    const res = await fetch(config.webhook, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; kandidaat-formulier/1.0)',
        'X-Kandidaten-Token': config.webhookToken,
      },
      body: JSON.stringify({
        id: rij.id, client_slug: rij.client_slug, formulier: rij.formulier,
        naam: rij.naam, telefoon: rij.telefoon, email: rij.email, bericht: rij.bericht,
        onderwerp: rij.payload.mailOnderwerp, test: rij.payload.test === true,
        consent_contact: rij.consent_contact, meldingen: sleutels,
      }),
      signal: AbortSignal.timeout(9500),
    });
    if (res.ok) resultaat = await res.json();
  } catch {
    console.error('[kandidaten] melding niet bevestigd', rij.id);
  }

  for (const rol of rollen) {
    if (resultaat?.[rol] === true) poging[rol] = { ...poging[rol], verstuurd: true };
    // Only a definitive rejection can clear a first attempt. A later failure
    // can't rule out acceptance of an earlier request whose reply was lost.
    if (resultaat?.[rol] === false && !mail[rol].sinds) poging[rol] = mail[rol];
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
