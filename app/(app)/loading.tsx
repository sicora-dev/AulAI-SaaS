export default function AppLoading() {
  return (
    <div style={{ padding: "32px 40px" }}>
      <div style={{ height: 12, width: 120, background: "var(--line)", borderRadius: 6, marginBottom: 10 }} />
      <div style={{ height: 28, width: 320, background: "var(--line)", borderRadius: 8, marginBottom: 20 }} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 20 }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="card" style={{ height: 96 }} />
        ))}
      </div>

      <div className="card" style={{ height: 360 }} />
    </div>
  );
}
