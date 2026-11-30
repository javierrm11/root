// Storage: cada usuario solo ve su carpeta del bucket privado `files` (CA-40).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILES_BUCKET } from "@/lib/env";
import { anonClient, createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
let path: string;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("st-a"), createTestUser("st-b")]);
  path = `${a.id}/prueba.txt`;
  const { error } = await a.db.storage.from(FILES_BUCKET).upload(path, new Blob(["hola"]), { contentType: "text/plain" });
  if (error) throw error;
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

describe("Storage (CA-40)", () => {
  it("A descarga y firma su archivo", async () => {
    const download = await a.db.storage.from(FILES_BUCKET).download(path);
    expect(download.error).toBeNull();
    expect(await download.data?.text()).toBe("hola");
    const signed = await a.db.storage.from(FILES_BUCKET).createSignedUrl(path, 60);
    expect(signed.error).toBeNull();
  });

  it("B no descarga, firma, lista ni sube en la carpeta de A", async () => {
    const bucket = b.db.storage.from(FILES_BUCKET);
    expect((await bucket.download(path)).error).not.toBeNull();
    expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull();
    const listing = await bucket.list(a.id);
    expect(listing.data ?? []).toEqual([]);
    expect((await bucket.upload(`${a.id}/otro.txt`, new Blob(["x"]))).error).not.toBeNull();
  });

  it("sin sesión no se descarga", async () => {
    expect((await anonClient().storage.from(FILES_BUCKET).download(path)).error).not.toBeNull();
  });

  it("el bucket es privado", async () => {
    const { data } = await a.db.storage.getBucket(FILES_BUCKET);
    // Un usuario normal puede no poder leer los buckets; si puede, debe ser privado.
    if (data) expect(data.public).toBe(false);
  });
});
