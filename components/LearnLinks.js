/** "Learn the theory" links for a game, from its catalog entry's `learn` field. */
export default function LearnLinks({ learn }) {
  if (!learn || !learn.links?.length) return null;
  return (
    <section className="panel learn" aria-labelledby="learn-theory">
      <h2 id="learn-theory" className="h2">Learn the theory</h2>
      <p className="muted">{learn.intro}</p>
      <ul className="learnList">
        {learn.links.map((l) => (
          <li key={l.href}>
            <a href={l.href}>{l.label}</a>
            {l.note ? <span>{l.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
