// Escribe .env.test con el Supabase local y crea los usuarios de prueba (dueño y pareja).
// Es idempotente: se puede ejecutar las veces que haga falta. Nunca lee .env (producción).
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
const url = status.API_URL;
const publishable = status.PUBLISHABLE_KEY || status.ANON_KEY;
const secret = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
if (!url || !publishable || !secret) throw new Error("supabase status no devolvió la URL y las claves: ¿está arrancado? (npm run db:start)");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`${url} no es un Supabase local`);

// Valores fijos de prueba: no son secretos (solo valen contra el Supabase local).
const USERS = {
  dueno: { email: "dueno@root.test", password: "dueno-test-1234" },
  pareja: { email: "pareja@root.test", password: "pareja-test-1234", mcpSecret: "ab".repeat(24) },
};

const env = {
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SECRET_KEY: secret,
  SUPABASE_DB_URL: status.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  GEMINI_API_KEY: "",
  GEMINI_MODEL: "",
  ROOT_EMAIL: USERS.dueno.email,
  ROOT_PASSWORD: USERS.dueno.password,
  MCP_SECRET: "mcp-secreto-del-dueno-para-tests-0123456789",
  CRON_SECRET: "cron-secreto-para-tests-0123456789",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
  VAPID_PRIVATE_KEY: "",
  VAPID_SUBJECT: "mailto:test@root.test",
  PAREJA_EMAIL: USERS.pareja.email,
  PAREJA_PASSWORD: USERS.pareja.password,
  PAREJA_MCP_SECRET: USERS.pareja.mcpSecret,
};

writeFileSync(
  ".env.test",
  "# Generado por npm run test:env contra el Supabase local. No lo edites ni lo subas.\n" +
    Object.entries(env)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") +
    "\n",
);

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function ensureUser({ email, password }) {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const found = data.users.find((u) => u.email === email);
  if (found) {
    const { error: updateError } = await admin.auth.admin.updateUserById(found.id, { password, email_confirm: true });
    if (updateError) throw updateError;
    return found.id;
  }
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (createError) throw createError;
  return created.user.id;
}

await ensureUser(USERS.dueno);
const parejaId = await ensureUser(USERS.pareja);
const { error } = await admin
  .from("settings")
  .upsert({ user_id: parejaId, mcp_secret: USERS.pareja.mcpSecret }, { onConflict: "user_id" });
if (error) throw error;

console.log(`.env.test listo (${url}) · usuarios: ${USERS.dueno.email}, ${USERS.pareja.email}`);
