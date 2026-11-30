// Helpers para lo que Next hace con excepciones (redirect, notFound).
import { expect } from "vitest";

/** Comprueba que la promesa lanza el redirect de Next hacia `path`. */
export async function expectRedirect(promise: Promise<unknown>, path: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, `se esperaba un redirect a ${path}`).toBeTruthy();
  const digest = String((error as { digest?: string }).digest ?? "");
  expect(digest.startsWith("NEXT_REDIRECT")).toBe(true);
  expect(digest.split(";")).toContain(path);
}

/** FormData a partir de un objeto. */
export function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return fd;
}
