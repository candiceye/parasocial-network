import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Standalone fixture server, no .env files, production credentials or API handlers.
export default defineConfig({
  envDir: false,
  plugins: [react()],
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("http://127.0.0.1:5206"),
    "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify("local-fixture-only"),
  },
  server: { host: "127.0.0.1", port: 5206, strictPort: true },
});
