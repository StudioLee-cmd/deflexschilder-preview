'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { KANDIDATEN } from '@/lib/kandidaten';
import { ORGANISATIE } from '@/lib/schema';

const ONZEKERE_ONTVANGST = {
  tekst: 'We konden de ontvangst niet bevestigen. Controleer je ontvangst met dezelfde gegevens, of bel of app André.',
  onzeker: true,
};

const WEIGERINGEN = {
  '409:vacature': 'We kunnen deze vacature nu niet bevestigen. Vraag André of de vacature nog openstaat.',
  '400:toestemming': 'De toestemmingsverklaring is gewijzigd. Open de pagina opnieuw of neem contact op met André.',
  '400:e-mailadres': 'Controleer je e-mailadres of laat het veld leeg.',
  '400:verplichte velden': 'Vul de verplichte velden in.',
};

function ContactKnoppen() {
  return (
    <div className="solliciteer__knoppen">
      <a className="btn btn--primair" href={`tel:${ORGANISATIE.telephone}`}>Bel André</a>
      <a className="btn btn--secundair" href={`https://wa.me/${ORGANISATIE.telephone.replace(/\D/g, '')}`}
        target="_blank" rel="noreferrer">WhatsApp André</a>
    </div>
  );
}

export default function KandidaatForm({ formulier, vacature, beschikbaar }) {
  const profiel = KANDIDATEN[formulier];
  const inschrijven = formulier === 'inschrijving';
  const [actiefOpPagina, zetActiefOpPagina] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const [ontvangst, zetOntvangst] = useState(null);
  const [fout, zetFout] = useState(null);
  const inzending = useRef(null);
  const actief = useRef(false);
  const status = useRef(null);

  useEffect(() => { zetActiefOpPagina(true); }, []);
  useEffect(() => {
    if ((ontvangst || fout) && status.current) {
      status.current.focus({ preventScroll: true });
      status.current.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }, [ontvangst, fout]);

  async function verstuur(event) {
    event.preventDefault();
    if (actief.current) return;
    if (!inzending.current) {
      const velden = Object.fromEntries(new FormData(event.currentTarget));
      try {
        inzending.current = {
          ...velden,
          id: crypto.randomUUID(),
          formulier,
          vacature,
          consent_contact: velden.consent_contact === 'on',
          consent_versie: profiel.versie,
        };
      } catch {
        zetFout({ tekst: 'We konden je gegevens niet versturen. Bel of app André.' });
        return;
      }
    }
    await verstuurInzending();
  }

  async function verstuurInzending() {
    if (actief.current) return;
    const aanvraag = inzending.current;
    actief.current = true;
    zetBezig(true);
    zetFout(null);
    try {
      const res = await fetch('/api/kandidaten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(aanvraag),
      });
      const antwoord = await res.json();
      if (res.ok && antwoord.ontvangen === true) {
        zetOntvangst(vorige => ({
          email: Boolean(aanvraag.email.trim()),
          mail: vorige?.mail || antwoord.bevestiging === true,
          klant: vorige?.klant || antwoord.klant === true,
          opnieuw: antwoord.opnieuw === true,
        }));
      } else {
        const weigering = WEIGERINGEN[`${res.status}:${antwoord?.error}`];
        if (weigering && !ontvangst) {
          inzending.current = null;
          zetFout({ tekst: weigering });
        } else {
          zetFout(ONZEKERE_ONTVANGST);
        }
      }
    } catch {
      zetFout(ONZEKERE_ONTVANGST);
    } finally {
      actief.current = false;
      zetBezig(false);
    }
  }

  if (!beschikbaar || !actiefOpPagina) {
    return (
      <div className="formulier">
        <p>Bel of app André om je {inschrijven ? 'in te schrijven' : 'sollicitatie door te geven'}.</p>
        <ContactKnoppen />
      </div>
    );
  }

  if (ontvangst) {
    const mailOpen = !ontvangst.klant || (ontvangst.email && !ontvangst.mail);
    return (
      <div className="kaartje kandidaat-ontvangst" ref={status} role="status" tabIndex={-1} aria-busy={bezig}>
        <p><strong>Je {profiel.naam.toLowerCase()} is ontvangen.</strong></p>
        <p>{ontvangst.klant
          ? 'André neemt contact met je op via het telefoonnummer dat je hebt opgegeven.'
          : 'We konden niet bevestigen dat André een e-mailmelding kreeg. Je gegevens zijn opgeslagen voor André.'}</p>
        {ontvangst.email && (
          <p>{ontvangst.mail
            ? 'We hebben je ook een bevestiging per e-mail gestuurd.'
            : 'We konden niet bevestigen dat je een bevestigingsmail kreeg.'}</p>
        )}
        {fout && <p>Opnieuw proberen is nu niet gelukt. Je {profiel.naam.toLowerCase()} blijft ontvangen.</p>}
        {mailOpen && (
          <>
            <ContactKnoppen />
            {ontvangst.opnieuw && (
              <button type="button" className="btn btn--secundair" disabled={bezig} onClick={verstuurInzending}>
                {bezig ? 'Bezig met versturen…' : 'Probeer de e-mail opnieuw'}
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  const alleenLezen = bezig || fout?.onzeker;
  return (
    <form className="formulier" method="post" action="/api/kandidaten" onSubmit={verstuur} aria-busy={bezig}>
      <label>Naam <input name="naam" autoComplete="name" required maxLength={120} readOnly={alleenLezen} /></label>
      {inschrijven && (
        <label>Woonplaats <input name="woonplaats" autoComplete="address-level2" required maxLength={80}
          placeholder="Bijv. Meppel" readOnly={alleenLezen} /></label>
      )}
      <label>Telefoon <input name="telefoon" type="tel" autoComplete="tel" required maxLength={40} readOnly={alleenLezen} /></label>
      <label>E-mail (optioneel) <input name="email" type="email" autoComplete="email" maxLength={160} readOnly={alleenLezen}
        aria-describedby={`${formulier}-email`} /></label>
      <p className="formulier__notitie" id={`${formulier}-email`}>Vul je e-mailadres in als je een ontvangstbevestiging per mail wilt.</p>
      {inschrijven && (
        <label>Wat voor schilder ben je? <input name="vak" required maxLength={120}
          placeholder="Bijv. allround, onderhoud of leerling" readOnly={alleenLezen} /></label>
      )}
      <label>{profiel.bericht} (optioneel)
        <textarea name="bericht" rows={4} maxLength={1500} placeholder={profiel.placeholder} readOnly={alleenLezen} />
      </label>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
        <label>Laat dit veld leeg <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="vinkje kandidaat-toestemming">
        <input name="consent_contact" type="checkbox" required disabled={alleenLezen} />
        <span>{profiel.toestemming}</span>
      </label>
      <p className="formulier__notitie"><Link href="/privacy">Wat doen we met je gegevens?</Link></p>
      {fout && (
        <div>
          <p className="zoek__melding" role="alert" ref={status} tabIndex={-1}>{fout.tekst}</p>
          <ContactKnoppen />
        </div>
      )}
      <button type="submit" className="btn btn--primair" style={{ justifySelf: 'start' }} disabled={bezig}>
        {bezig ? 'Bezig met versturen…' : fout?.onzeker ? 'Controleer je ontvangst' : profiel.knop}
      </button>
    </form>
  );
}
