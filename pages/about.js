import Link from "next/link";
import Seo from "../components/Seo";
import { ALL_GAMES, WEB_GAMES } from "../lib/games";
import ROADMAP from "../lib/roadmap.json";
import { SITE } from "../lib/site";

// Android releases marked "coming-soon" in the catalog, so the roadmap stays in sync with games.json.
const ANDROID_SOON = ALL_GAMES.filter((g) => g.platforms.android === "coming-soon").map((g) => ({
  title: g.platforms.web ? `${g.title} for Android` : g.title,
  genre: g.genre,
  blurb: g.platforms.web ? "The browser game, as an Android app." : g.tagline,
  accent: g.accent,
  href: `/games/${g.slug}`,
  status: "Coming to Android",
}));

const COMING = [...ROADMAP.map((r) => ({ status: "Coming soon", ...r })), ...ANDROID_SOON];

function RoadmapCard({ item }) {
  const body = (
    <>
      <div className="cardTop">
        <span className="cardGlyph" aria-hidden="true">{item.title.charAt(0)}</span>
        <span className="tag">{item.genre}</span>
      </div>
      <h3 className="cardTitle">{item.title}</h3>
      <p className="cardText">{item.blurb}</p>
      <span className="cardCta">{item.status}</span>
    </>
  );
  return item.href ? (
    <Link href={item.href} className="card" style={{ "--accent": item.accent }}>
      {body}
    </Link>
  ) : (
    <div className="card cardStatic" style={{ "--accent": item.accent }}>
      {body}
    </div>
  );
}

export default function About() {
  const social = SITE.social || [];
  return (
    <>
      <Seo
        title="About"
        path="/about"
        description="Open Loop Apps is an independent studio making small browser games that teach a skill through play. What we make, how we build, and what is coming next."
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: SITE.name,
          url: SITE.url,
          email: SITE.email,
          logo: `${SITE.url}/icon-512.png`,
          ...(social.length ? { sameAs: social.map((s) => s.href) } : {}),
        }}
      />

      <section className="pageHead">
        <h1 className="h1">About {SITE.name}</h1>
        <p className="lead">An independent studio making small browser games with tight loops.</p>
      </section>

      <article className="prose">
        <h2 className="h2">What we make</h2>
        <p>
          Games that teach a skill through play: subnetting, reading music, ear training. You learn by doing, not
          by reading instructions.
        </p>
        <p>
          Everything runs in the browser on phone and desktop. No accounts, no installs. Progress is saved on your
          device.
        </p>

        <h2 className="h2">How we build</h2>
        <ul className="list">
          <li>Minimal text. Symbols, color and sound carry the game, so it works in any language.</li>
          <li>No mindless progress. You move forward by making the right call, not by holding a key.</li>
          <li>Web first. A game ships in the browser before it goes native.</li>
          <li>Free to play, supported by ads.</li>
        </ul>

        <h2 className="h2">Out now</h2>
        <p>
          {WEB_GAMES.length} games you can play right now, including{" "}
          <Link href="/games/echoes-of-eternity">Echoes of Eternity</Link>, an isometric action RPG.
        </p>
        <p>
          <Link className="btn btnPrimary" href="/games">
            All games
          </Link>
        </p>
      </article>

      <section aria-labelledby="coming-soon">
        <h2 id="coming-soon" className="h2">Coming soon</h2>
        <div className="grid">
          {COMING.map((item) => (
            <RoadmapCard key={item.title} item={item} />
          ))}
        </div>
      </section>

      {social.length ? (
        <section aria-labelledby="follow">
          <h2 id="follow" className="h2">Follow</h2>
          <div className="social">
            {social.map((s) => (
              <a key={s.href} className="btn" href={s.href} target="_blank" rel="noopener noreferrer me">
                {s.label}
              </a>
            ))}
          </div>
        </section>
      ) : null}

      <section className="prose" aria-labelledby="get-in-touch">
        <h2 id="get-in-touch" className="h2">Get in touch</h2>
        <p>
          Feedback, bug reports and business inquiries: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>, or see
          the <Link href="/contact">contact page</Link>.
        </p>
      </section>
    </>
  );
}
