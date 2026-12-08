export default function Loading() {
  return (
    <main
      aria-label="Loading Indexingo"
      aria-busy="true"
      style={{
        minHeight: "65vh",
        display: "grid",
        placeItems: "center",
        padding: "48px 20px",
      }}
    >
      <section
        style={{
          width: "min(760px, 100%)",
          padding: "28px",
          border: "1px solid rgba(255,255,255,.72)",
          borderRadius: "24px",
          background: "rgba(255,255,255,.68)",
          boxShadow: "0 18px 48px rgba(49,78,112,.10)",
          backdropFilter: "blur(18px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px" }}>
          <span
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "14px",
              background: "linear-gradient(135deg,#b9ddf7,#6389b6)",
              boxShadow: "0 6px 18px rgba(99,137,182,.24)",
            }}
          />
          <div style={{ display: "grid", gap: "7px", flex: 1 }}>
            <span style={{ width: "38%", height: "12px", borderRadius: "99px", background: "rgba(99,137,182,.25)" }} />
            <span style={{ width: "58%", height: "8px", borderRadius: "99px", background: "rgba(99,137,182,.14)" }} />
          </div>
        </div>
        <div style={{ width: "70%", height: "26px", borderRadius: "8px", background: "rgba(99,137,182,.16)", marginBottom: "14px" }} />
        <div style={{ width: "92%", height: "10px", borderRadius: "99px", background: "rgba(99,137,182,.12)", marginBottom: "9px" }} />
        <div style={{ width: "76%", height: "10px", borderRadius: "99px", background: "rgba(99,137,182,.12)", marginBottom: "26px" }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: "10px" }}>
          {[0, 1, 2].map((item) => (
            <div key={item} style={{ height: "76px", borderRadius: "14px", border: "1px solid rgba(99,137,182,.14)", background: "rgba(226,238,250,.46)" }} />
          ))}
        </div>
        <p style={{ margin: "22px 0 0", color: "#63809e", fontSize: "12px", fontWeight: 700, letterSpacing: ".04em" }}>
          Preparing your SEO workspace…
        </p>
      </section>
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          main[aria-busy="true"] section > div,
          main[aria-busy="true"] section > p {
            animation: indexingo-loading-pulse 1.5s ease-in-out infinite alternate;
          }
          @keyframes indexingo-loading-pulse {
            from { opacity: .55; }
            to { opacity: 1; }
          }
        }
        @media (prefers-color-scheme: dark) {
          main[aria-busy="true"] section {
            background: rgba(18,29,43,.82) !important;
            border-color: rgba(200,220,245,.12) !important;
          }
          main[aria-busy="true"] section > p { color: #b9d4ef !important; }
        }
      `}</style>
    </main>
  );
}
