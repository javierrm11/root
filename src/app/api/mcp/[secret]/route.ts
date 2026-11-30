import { createMcpHandler } from "mcp-handler";
import { emailForMcpSecret, runAsOwner, runAsUser, sameSecret } from "@/lib/supabase/owner";
import { MCP_TOOLS } from "@/features/mcp/tools";

// Servidor MCP para conectar root a Claude (claude.ai → Conectores personalizados).
// La URL lleva un secreto (MCP_SECRET del dueño o settings.mcp_secret de cada usuario): sin él, 404.

// Leer un PDF escaneado (lo transcribe Gemini) puede tardar.
export const maxDuration = 300;

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

const handler = createMcpHandler(
  (server) => {
    for (const tool of MCP_TOOLS) {
      server.registerTool(tool.name, { title: tool.name, description: tool.description, inputSchema: tool.input }, async (args: unknown) => {
        try {
          const result = await tool.run(args as never);
          if (result && typeof result === "object" && "error" in result && result.error) {
            return { ...text(`Error: ${String(result.error)}`), isError: true };
          }
          if (result === undefined) return text("Hecho.");
          // Herramientas que devuelven una imagen (ver_pagina): Claude la ve junto a su texto.
          if (result && typeof result === "object" && "imagen" in result) {
            const { text: caption, imagen } = result as { text: string; imagen: { data: string; mimeType: string } };
            return { content: [{ type: "text" as const, text: caption }, { type: "image" as const, ...imagen }] };
          }
          return text(typeof result === "string" ? result : JSON.stringify(result));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return { ...text(`Error: ${message.includes("NEXT_HTTP_ERROR_FALLBACK") ? "No encontrado" : message}`), isError: true };
        }
      });
    }
  },
  { serverInfo: { name: "root", version: "1.0.0" } },
);

async function handle(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  // El dueño entra con MCP_SECRET; cualquier otro usuario, con el secreto que generó en Ajustes.
  if (sameSecret(secret, process.env.MCP_SECRET)) return runAsOwner(() => handler(request));
  const email = await emailForMcpSecret(secret);
  if (!email) return new Response("Not found", { status: 404 });
  return runAsUser(email, () => handler(request));
}

export { handle as GET, handle as POST, handle as DELETE };
