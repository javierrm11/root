-- ════════════════════════════════════════════════════════════════════
-- root · Fase 8 — Un conector de Claude (MCP) por usuario
-- El dueño usa MCP_SECRET (.env). Cualquier otro usuario genera el suyo en Ajustes:
-- la URL /api/mcp/<mcp_secret> entra en su cuenta (con SUPABASE_SECRET_KEY, ver owner.ts).
-- Solo su dueño puede leerlo (RLS de settings).
-- ════════════════════════════════════════════════════════════════════

alter table public.settings
  add column mcp_secret text unique check (mcp_secret is null or char_length(mcp_secret) >= 32);
