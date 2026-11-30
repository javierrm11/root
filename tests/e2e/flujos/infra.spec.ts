// La base de los flujos (CA-2, CA-3).
import { admin, BUCKET, createE2EUser, deleteE2EUser } from "../support/e2e-user";
import { expect, test } from "../support/fixtures";

test("la fixture crea un usuario con sesión y al borrarlo no queda nada (CA-2)", async ({ page, usuario }) => {
  await expect(page).toHaveURL("/");
  expect(usuario.email).toMatch(/^e2e-[0-9a-f]{8}@root\.test$/);

  const other = await createE2EUser();
  expect((await other.db.from("subjects").insert({ name: "Temporal" })).error).toBeNull();
  const upload = await other.db.storage.from(BUCKET).upload(`${other.id}/prueba.txt`, "hola", { contentType: "text/plain" });
  expect(upload.error).toBeNull();
  await deleteE2EUser(other.id);

  expect((await admin().auth.admin.getUserById(other.id)).data.user).toBeNull();
  expect((await admin().from("subjects").select("id").eq("user_id", other.id)).data).toEqual([]);
  expect((await admin().storage.from(BUCKET).list(other.id)).data).toEqual([]);
});

test("un alert hace fallar el test y los confirm se aceptan (CA-3)", async ({ page }) => {
  test.fail(); // se espera el fallo: «La página ha fallado: alert «fallo»»
  expect(await page.evaluate(() => window.confirm("¿Seguro?"))).toBe(true);
  await page.evaluate(() => window.alert("fallo"));
});
