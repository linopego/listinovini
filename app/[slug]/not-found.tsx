export default function NotFound() {
  return (
    <div className="vetrina" data-mode="dinner">
      <main className="v-wrap v-empty" style={{ minHeight: "100dvh", display: "grid", placeContent: "center" }}>
        <p>Questa carta non esiste.</p>
      </main>
    </div>
  );
}
