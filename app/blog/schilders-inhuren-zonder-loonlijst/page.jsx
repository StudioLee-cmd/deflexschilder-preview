import Link from 'next/link';
import Kruimel from '@/components/Kruimel';
import { BASIS, ORG_ID, WEBSITE_ID } from '@/lib/schema';
import BeeldAI from '@/components/BeeldAI';

// Artikel 2026-W53-schilders-inhuren-zonder-loonlijst, geplaatst door de artikelroute van StudioLee. Een wijziging gaat via het artikel zelf, niet in dit bestand.
const SLUG = 'schilders-inhuren-zonder-loonlijst';

const URL_ARTIKEL = `${BASIS}/blog/${SLUG}`;

const TITEL = 'Schilders inhuren zonder ze op de loonlijst te zetten';

export const metadata = {
  title: 'Schilders inhuren zonder ze op de loonlijst te zetten',
  description:
    'Schilders inhuren zonder loonlijst? Lees hoe je als kleiner bedrijf structurele schilderscapaciteit plant voor terugkerend werk in Noord-Nederland.',
  alternates: { canonical: `/blog/${SLUG}` },
  openGraph: { images: ['/img/blog/schilders-inhuren-zonder-loonlijst.jpg'], type: 'article', title: TITEL, publishedTime: '2026-12-30' },
};

const ARTIKEL_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  '@id': `${URL_ARTIKEL}#artikel`,
  headline: TITEL,
  image: `${BASIS}/img/blog/schilders-inhuren-zonder-loonlijst.jpg`,
  inLanguage: 'nl',
  datePublished: '2026-12-30',
  dateModified: '2026-12-30',
  author: { '@id': ORG_ID },
  publisher: { '@id': ORG_ID },
  isPartOf: { '@id': WEBSITE_ID },
  mainEntityOfPage: URL_ARTIKEL,
  articleSection: 'Voor opdrachtgevers',
  about: [{ '@type': 'Thing', name: 'Extra schilders inhuren' }],
};

export default function Artikel() {
  return (
    <>
      <Kruimel
        items={[
          { naam: 'Nieuws', href: '/blog' },
          { naam: 'Schilders inhuren zonder loonlijst' },
        ]}
      />

      <article data-ns-article="2026-W53-schilders-inhuren-zonder-loonlijst" data-ns-version="8e437618696a" className="container" style={{ paddingBottom: 60 }}>
        <header className="paginakop" style={{ maxWidth: 820 }}>
          <span className="kicker">Voor opdrachtgevers · extra schilders inhuren</span>
          <h1>Schilders inhuren zonder ze op de loonlijst te zetten</h1>
          <p className="lead" style={{ marginTop: 12 }}>Terugkerend schilderwerk vraagt geen vaste schilder in dienst. Zo plan je structurele schilderscapaciteit voor je bedrijf.</p>
        </header>

        <div className="kerndata" style={{ maxWidth: 820 }}>
          <strong>In het kort</strong>
          <dl>
            <div><dt>Voor wie</dt><dd>Opdrachtgevers</dd></div>
            <div><dt>De vraag</dt><dd>Hoe huur ik schilders in zonder ze op de loonlijst te zetten?</dd></div>
            <div><dt>Leestijd</dt><dd>3 minuten</dd></div>
          </dl>
        </div>

        <div className="artikelhero" style={{ maxWidth: 820 }}>
          <BeeldAI
            src="/img/blog/schilders-inhuren-zonder-loonlijst.jpg"
            alt="Een vakschilder werkt aan gele kozijnen, met gereedschap naast de gevel."
            badge={null}
          />
        </div>

        <div className="prose">
          <p>Je hebt elk jaar schilderwerk. Soms een paar weken achter elkaar, soms verspreid over het seizoen. Een schilder in vaste dienst nemen voelt dan als een grote stap: ook in de stille weken loopt het salaris door, en goed personeel vinden en houden kost tijd. Toch wil je niet elke keer opnieuw zoeken als het werk er ligt. Voor veel kleinere bedrijven is dat precies de vraag: hoe heb je structureel schilderscapaciteit, zonder er meteen iemand voor op de loonlijst te zetten?</p>
          <h2>Kijk eerst naar het patroon in je werk</h2>
          <p>Pak de projecten van het afgelopen jaar erbij. In welke maanden had je schilders nodig, voor hoeveel weken en voor wat voor werk? Was het vooral buitenwerk in het voorjaar, onderhoud in een vast ritme of telkens een piek rond de oplevering? Dat patroon zegt meer over je behoefte dan het aantal klussen. Komt hetzelfde werk elk jaar terug, dan is er geen sprake van een losse klus, maar van een terugkerende vraag. En die kun je ook zo plannen.</p>
          <h2>Beschrijf het werk, niet alleen de functie</h2>
          <p>‘Schilder gezocht’ zegt weinig. Schrijf op welk werk er ligt: kozijnen, binnenwerk, onderhoud aan bewoonde panden, werk op hoogte. Noem welke ervaring daarvoor nodig is en of iemand zelfstandig moet kunnen werken of met een vaste ploeg meedraait. Zet erbij waar het werk is en hoe lang je iemand nodig hebt. Met die informatie kan een match gemaakt worden op vakmanschap, niet alleen op beschikbaarheid.</p>
          <h2>Kies voor langere inzet waar het kan</h2>
          <p>Een vakman die vaker bij hetzelfde bedrijf werkt, kent na een tijd de panden, de werkwijze en de collega’s. Dat scheelt uitleg bij elke start en het komt de kwaliteit ten goede. Daarom werkt De Flexschilder liever aan structurele inzet en terugkerend werk dan aan een paar losse klusdagen. Voor jou betekent dat: je bouwt een vaste werkrelatie op met vakmensen, zonder dat je alles zelf hoeft te regelen.</p>
          <h2>Bespreek wat er bij de inzet komt kijken</h2>
          <p>Voordat iemand begint, wil je weten hoe de afspraken lopen. Wie is het aanspreekpunt als het werk verandert? Hoe gaat het met uren, gereedschap en materiaal? En wat gebeurt er als je de inzet wilt verlengen of juist wilt afbouwen? Bespreek dat vooraf, dan weet iedereen waar hij aan toe is. Ook vragen over personeel, de cao of het binden van je eigen mensen kun je daarbij meenemen. André denkt daar als sparringpartner graag over mee.</p>
          <h2>Begin op tijd</h2>
          <p>Goede schilders zijn vaak al ruim van tevoren ingepland. Weet je nu al welk werk in het voorjaar start? Dan is januari een goed moment om het gesprek te voeren. Hoe eerder de vraag er ligt, hoe meer ruimte er is om de juiste vakman te zoeken in plaats van de eerste die vrij is.</p>
          <p>Wil je schilders inhuren voor terugkerend werk in Noord-Nederland? Lees hoe De Flexschilder bedrijven helpt <Link href="/schilders-inhuren">schilders in te huren</Link> en beschrijf je werk in de <Link href="/aanvraag">aanvraag</Link>. Meer over André en de aanpak lees je op <Link href="/over-ons">Over ons</Link>.</p>
        </div>
      </article>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ARTIKEL_SCHEMA) }} />
    </>
  );
}
