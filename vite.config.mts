import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Dev only: serve /api/*.ts handlers (same files Vercel deploys) from the Vite server. */
function devApi(): Plugin {
  return {
    name: "dev-api",
    apply: "serve",
    configureServer(server) {
      Object.assign(process.env, loadEnv("development", process.cwd(), ""));
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([a-z-]+)/);
        if (!m) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const text = Buffer.concat(chunks).toString();
          (req as any).body = text ? JSON.parse(text) : {};
          const shim: any = res;
          shim.status = (code: number) => { res.statusCode = code; return shim; };
          shim.json = (obj: unknown) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); return shim; };
          await mod.default(req, shim);
        } catch (e: any) {
          res.statusCode = 500; res.end(JSON.stringify({ error: e?.message || String(e) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devApi()],
  server: { port: 5199 },
  test: { include: ["tests/**/*.test.ts"] },
} as any);
