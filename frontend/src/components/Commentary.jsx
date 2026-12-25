export default function Commentary({ balls = [] }) {
  return (
    <section className="card commentary" id="commentary">
      <div className="section-title">
        <div>
          <span className="eyebrow">LIVE MATCH UPDATES</span>
          <h2>Ball-by-ball commentary</h2>
        </div>
        <span className="muted">{balls.length} deliveries</span>
      </div>

      <div className="ball-list">
        {balls.length ? (
          [...balls].reverse().slice(0, 30).map((b) => (
            <article className="ball-item" key={b.seq}>
              <b>{b.over_number}.{b.ball_number}</b>

              <span className="ball-runs">
                {b.wicket ? "WICKET" : `${b.runs}${b.extras ? " + extra" : ""}`}
              </span>

              <p>{b.commentary || "Delivery recorded"}</p>
            </article>
          ))
        ) : (
          <p className="muted">Waiting for the first delivery...</p>
        )}
      </div>
    </section>
  );
}