import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Veloroute Planner", template: "%s | Veloroute" },
  description: "Cycling routes of the length you want, from wherever you start.",
};

export const viewport: Viewport = { themeColor: "#131614", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
