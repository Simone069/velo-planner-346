import Link from "next/link";
import TopBar from "@/components/TopBar";

export default function NotFound() {
  return (
    <div className="page">
      <TopBar />
      <main>
        <h1>Route not found</h1>
        <p>The link may be incomplete, or its owner deleted the route. <Link href="/">Plan a new one</Link>.</p>
      </main>
    </div>
  );
}
