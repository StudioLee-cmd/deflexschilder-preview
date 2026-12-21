import { ORGANISATIE } from './schema';

export const KANDIDATEN = {
  sollicitatie: {
    naam: 'Sollicitatie',
    knop: 'Solliciteer',
    bericht: 'Korte toelichting',
    placeholder: 'Wat voor werk doe je nu?',
    versie: 'sollicitatie.1',
    toestemming: `${ORGANISATIE.name} mag mijn gegevens gebruiken om mijn sollicitatie te behandelen en contact met mij op te nemen.`,
  },
  inschrijving: {
    naam: 'Inschrijving',
    knop: 'Inschrijven',
    bericht: 'Vertel kort iets over jezelf',
    placeholder: 'Ervaring, wat je zoekt, wanneer je kunt beginnen…',
    versie: 'inschrijving.1',
    toestemming: `${ORGANISATIE.name} mag mijn gegevens gebruiken om passend werk te zoeken en contact met mij op te nemen.`,
  },
};
