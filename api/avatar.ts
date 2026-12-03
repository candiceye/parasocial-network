import type { VercelRequest, VercelResponse } from "@vercel/node";

/** Keep old install links working without serving personalized artwork or metadata. */
export default function handler(req: VercelRequest, res: VercelResponse) {
  const asset = new URL(req.url || "/", "http://localhost").searchParams.get("asset") || "";
  const destinations: Record<string, string> = {
    install: "/?install=1", manifest: "/manifest.webmanifest?v=beanie1",
    "180": "/icons/apple-touch-icon.png?v=beanie1", "192": "/icons/icon-192.png?v=beanie1",
    "512": "/icons/icon-512.png?v=beanie1", maskable: "/icons/maskable-512.png?v=beanie1",
  };
  res.setHeader("Cache-Control", "no-store");
  if (!destinations[asset]) { res.status(404).end(); return; }
  res.setHeader("Location", destinations[asset]);
  res.status(307).end();
}
