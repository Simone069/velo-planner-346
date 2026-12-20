import Link from "next/link";
import TopBar from "@/components/TopBar";

export default function NotFound() {
  return (
    <div className="theme-paper page">
      <TopBar />
      <main>
        <div className="page-head">
          <p className="eyebrow"><b>404</b> · Off the map</p>
          <h1>Route <span style={{ color: "var(--signal-text)" }}>not found.</span></h1>
          <p className="lede">The link may be incomplete, or its owner deleted the route.</p>
          <Link className="btn" href="/plan" style={{ justifySelf: "start" }}>Plan a new one <span className="arrow" aria-hidden="true">→</span></Link>
        </div>
      </main>
    </div>
  );
}
