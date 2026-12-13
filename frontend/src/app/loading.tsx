export default function Loading() {
  return (
    // Full height, so the footer starts off screen instead of jumping down when the page arrives.
    <div style={{ marginTop: 44, minHeight: "100vh" }} aria-busy="true">
      <div className="skel" style={{ height: 54, width: "58%", marginBottom: 16 }} />
      <div className="skel" style={{ height: 20, width: "42%", marginBottom: 34 }} />
      <div className="skel" style={{ height: 220 }} />
    </div>
  );
}
