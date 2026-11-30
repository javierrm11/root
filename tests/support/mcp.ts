// Cliente JSON-RPC mínimo para el servidor MCP (Streamable HTTP): llama a la función de la ruta
// dentro del proceso, con un Request construido a mano. Entiende respuestas en JSON y en SSE.
type Handler = (request: Request, ctx: { params: Promise<{ secret: string }> }) => Promise<Response>;

type RpcResult = { status: number; body: { result?: Record<string, unknown>; error?: unknown } | null };

let nextId = 1;

export function mcpClient(handler: Handler, secret: string) {
  let session: string | null = null;

  async function rpc(method: string, params: Record<string, unknown> = {}): Promise<RpcResult> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (session) headers["mcp-session-id"] = session;
    const request = new Request(`http://localhost:3000/api/mcp/${secret}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
    });
    const response = await handler(request, { params: Promise.resolve({ secret }) });
    session = response.headers.get("mcp-session-id") ?? session;
    const text = await response.text();
    return { status: response.status, body: parse(text) };
  }

  return {
    rpc,
    initialize: () =>
      rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "tests", version: "1.0.0" } }),
    async listTools() {
      const { body } = await rpc("tools/list");
      return (body?.result?.tools as Array<{ name: string }>).map((t) => t.name);
    },
    /** Llama a una herramienta y devuelve su texto y si es un error. */
    async call(name: string, args: Record<string, unknown> = {}) {
      const { body } = await rpc("tools/call", { name, arguments: args });
      const result = body?.result as { content?: Array<{ text: string }>; isError?: boolean } | undefined;
      return { text: result?.content?.map((c) => c.text).join("\n") ?? JSON.stringify(body), isError: Boolean(result?.isError) };
    },
  };
}

function parse(text: string): RpcResult["body"] {
  if (!text) return null;
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed);
  // SSE: el último `data:` con el mensaje JSON-RPC.
  const data = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  return data.length ? JSON.parse(data[data.length - 1]) : null;
}
