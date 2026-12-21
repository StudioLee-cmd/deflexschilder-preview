import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { kandidaatMeldingen, meldKandidaat } from './kandidaten-mail.js';

const buitenVenster = 45 * 60_000;

function fixture(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const mail = kandidaatMeldingen(true);
  let rij = { id: randomUUID(), payload: { mail } };
  const ledger = {
    async lees() { return rij; },
    async schrijfMail(vorige, volgende) {
      if (vorige.payload.mail.versie !== rij.payload.mail.versie) return;
      rij = { ...rij, payload: { mail: { ...volgende, versie: randomUUID() } } };
      return rij;
    },
  };
  const config = { webhook: new URL('/notifier', 'http://localhost'), webhookToken: randomUUID() };
  const pogingen = [];
  return {
    mail, pogingen, lees: ledger.lees,
    meld: () => meldKandidaat(config, ledger, rij),
    antwoord(fn) {
      t.mock.method(globalThis, 'fetch', async (_url, options) => {
        const aanvraag = JSON.parse(options.body);
        pogingen.push(aanvraag);
        return fn(aanvraag);
      });
    },
  };
}

test('a saved client alert survives an outage beyond the confirmation window', async t => {
  const f = fixture(t);
  let beschikbaar = false;
  f.antwoord(aanvraag => {
    if (!beschikbaar) return new Response(null, { status: 503 });
    assert.deepEqual(aanvraag.meldingen, {});
    assert.deepEqual(aanvraag.hercontroleKlant, {
      sleutel: f.mail.klant.sleutel, sinds: Date.now() - buitenVenster,
    });
    return Response.json({ klant: true });
  });
  assert.deepEqual(await f.meld(), { ontvangen: true, klant: false, bevestiging: false, opnieuw: true });

  t.mock.timers.tick(buitenVenster);
  beschikbaar = true;
  await Promise.all([f.meld(), f.meld()]);
  assert.deepEqual(await f.meld(), { ontvangen: true, klant: true, bevestiging: false, opnieuw: false });
  assert.equal(f.pogingen.length, 2);
  assert.equal((await f.lees()).payload.mail.klant.verstuurd, true);
});

test('an overdue alert stays owed when the provider history cannot be checked', async t => {
  const f = fixture(t);
  f.antwoord(() => Response.json({ klant: null }));
  await f.meld();
  t.mock.timers.tick(buitenVenster);
  assert.deepEqual(await f.meld(), { ontvangen: true, klant: false, bevestiging: false, opnieuw: true });
  assert.equal((await f.lees()).payload.mail.klant.sinds, Date.now() - buitenVenster);
});
