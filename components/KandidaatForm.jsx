'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { KANDIDATEN } from '@/lib/kandidaten';
import { ORGANISATIE } from '@/lib/schema';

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
  const [fout, zetFout] = useState('');
  const sleutel = useRef(null);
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
    actief.current = true;
    zetBezig(true);
    zetFout('');
    const velden = Object.fromEntries(new FormData(event.currentTarget));
    try {
      sleutel.current ??= crypto.randomUUID();
      const res = await fetch('/api/kandidaten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...velden,
          id: sleutel.current,
          formulier,
          vacature,
          consent_contact: velden.consent_contact === 'on',
          consent_versie: profiel.versie,
        }),
      });
      const antwoord = await res.json();
      if (res.ok && antwoord.ontvangen === true) {
        zetOntvangst({ email: Boolean(velden.email.trim()), mail: antwoord.bevestiging === true });
      } else {
        const fouten = {
          vacature: 'We kunnen deze vacature nu niet bevestigen. Vraag André of de vacature nog openstaat.',
          toestemming: 'De toestemmingsverklaring is gewijzigd. Open de pagina opnieuw of neem contact op met André.',
          'e-mailadres': 'Controleer je e-mailadres of laat het veld leeg.',
          'verplichte velden': 'Vul de verplichte velden in.',
        };
        zetFout(fouten[antwoord.error] || 'We konden de ontvangst niet bevestigen. Bel of app André om het te controleren.');
      }
    } catch {
      zetFout('We konden de ontvangst niet bevestigen. Bel of app André om het te controleren.');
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
    return (
      <div className="kaartje kandidaat-ontvangst" ref={status} role="status" tabIndex={-1}>
        <p><strong>Je {profiel.naam.toLowerCase()} is ontvangen.</strong></p>
        <p>André neemt contact met je op via het telefoonnummer dat je hebt opgegeven.</p>
        {ontvangst.email && (
          <p>{ontvangst.mail
            ? 'We hebben je ook een bevestiging per e-mail gestuurd.'
            : 'We konden de bevestigingsmail niet versturen. Je bericht is wel ontvangen.'}</p>
        )}
      </div>
    );
  }

  return (
    <form className="formulier" method="post" action="/api/kandidaten" onSubmit={verstuur}
      onChange={() => { if (!actief.current) sleutel.current = null; }} aria-busy={bezig}>
      <label>Naam <input name="naam" autoComplete="name" required maxLength={120} readOnly={bezig} /></label>
      {inschrijven && (
        <label>Woonplaats <input name="woonplaats" autoComplete="address-level2" required maxLength={80}
          placeholder="Bijv. Meppel" readOnly={bezig} /></label>
      )}
      <label>Telefoon <input name="telefoon" type="tel" autoComplete="tel" required maxLength={40} readOnly={bezig} /></label>
      <label>E-mail (optioneel) <input name="email" type="email" autoComplete="email" maxLength={160} readOnly={bezig}
        aria-describedby={`${formulier}-email`} /></label>
      <p className="formulier__notitie" id={`${formulier}-email`}>Vul je e-mailadres in als je een ontvangstbevestiging per mail wilt.</p>
      {inschrijven && (
        <label>Wat voor schilder ben je? <input name="vak" required maxLength={120}
          placeholder="Bijv. allround, onderhoud of leerling" readOnly={bezig} /></label>
      )}
      <label>{profiel.bericht} (optioneel)
        <textarea name="bericht" rows={4} maxLength={1500} placeholder={profiel.placeholder} readOnly={bezig} />
      </label>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
        <label>Laat dit veld leeg <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="vinkje kandidaat-toestemming">
        <input name="consent_contact" type="checkbox" required disabled={bezig} />
        <span>{profiel.toestemming}</span>
      </label>
      <p className="formulier__notitie"><Link href="/privacy">Wat doen we met je gegevens?</Link></p>
      {fout && (
        <div>
          <p className="zoek__melding" role="alert" ref={status} tabIndex={-1}>{fout}</p>
          <ContactKnoppen />
        </div>
      )}
      <button type="submit" className="btn btn--primair" style={{ justifySelf: 'start' }} disabled={bezig}>
        {bezig ? 'Bezig met versturen…' : profiel.knop}
      </button>
    </form>
  );
}
