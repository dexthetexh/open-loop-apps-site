import GameCard from "./GameCard";
import { NETWORK_GAMES, NETREADY_STUDY_URL } from "../lib/games";

/** Networking games plus a pointer to NetReady.tools study material. */
export default function NetworkGames({ headingLevel = "h2" }) {
  if (!NETWORK_GAMES.length) return null;
  const H = headingLevel;
  return (
    <section aria-labelledby="network-games" className="netGames">
      <H id="network-games" className="h2">Network games</H>
      <p className="sectionLead">
        Practice networking skills as arcade games. Studying for the CCNA?{" "}
        <a href={NETREADY_STUDY_URL}>NetReady.tools has free practice exams, study banks and labs</a>.
      </p>
      <div className="grid">
        {NETWORK_GAMES.map((g) => (
          <GameCard key={g.slug} game={g} />
        ))}
      </div>
    </section>
  );
}
