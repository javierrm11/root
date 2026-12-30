import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Los e2e construyen en otra carpeta (NEXT_DIST_DIR=.next-e2e): ese build lleva las URL del
  // Supabase local incrustadas y nunca debe confundirse con uno de producción.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  // Figuras (spec 004): el módulo nativo no se empaqueta, y las fuentes viajan con la ruta MCP.
  serverExternalPackages: ["@napi-rs/canvas"],
  outputFileTracingIncludes: { "/api/mcp/*": ["./assets/fonts/*", "./assets/linkedin/**/*"] },
  partialPrefetching: true,
  // Datos de cada pantalla ("use cache: private" + cacheLife("pantalla")): 5 min en el navegador.
  // Con stale ≥ 5 min entran en el App Shell que se precarga con los enlaces (barra inferior, tarjetas…),
  // así que al pulsar, la pantalla sale ya con sus datos. refresh() en las Server Actions la vacía.
  cacheLife: {
    pantalla: { stale: 300, revalidate: 300, expire: 3600 },
  },
  experimental: {
    // Las páginas ya visitadas se quedan 5 min en el navegador y vuelven al instante.
    // Las Server Actions llaman a refresh(), que vacía esta caché: lo que cambias en la app no se queda viejo.
    // Lo que cambie fuera (Claude por MCP, otro dispositivo) se recarga al volver a la app (RefreshOnReturn).
    staleTimes: { dynamic: 300, static: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Clientes y Finanzas pasaron a Empresa (spec 021): los avisos ya guardados siguen apuntando a la ruta vieja.
  async redirects() {
    return [
      { source: "/proyectos/clientes", destination: "/empresa/clientes", permanent: false },
      { source: "/proyectos/finanzas", destination: "/empresa/finanzas", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
