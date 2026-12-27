// Base de los flujos: cada test tiene su usuario, entra por /login y usa una página estricta
// (acepta los confirm; un alert, un error de la página o «Algo ha fallado» hacen fallar el test).
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { createE2EUser, deleteE2EUser, type E2EUser } from "./e2e-user";
import { addDays, nowTime, todayISO } from "./fechas";

type Fixtures = {
  usuario: E2EUser;
  /** Inserta una fila como el usuario del test. Siempre antes de navegar (la app cachea 5 min). */
  sembrar: (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>;
  /** Hoy en Madrid. */
  hoy: string;
  /** Hoy desplazado: dia(-1), dia(10)… */
  dia: (offset: number) => string;
};

export const test = base.extend<Fixtures>({
  usuario: async ({}, use) => {
    const user = await createE2EUser();
    await use(user);
    await deleteE2EUser(user.id);
  },

  sembrar: async ({ usuario }, use) => {
    await use(async (table, fields) => {
      const { data, error } = await usuario.db.from(table).insert(fields).select().single();
      if (error) throw new Error(`No se pudo sembrar ${table}: ${error.message}`);
      return data as { id: string };
    });
  },

  hoy: async ({}, use, testInfo) => {
    // A punto de cambiar de día, el test y el servidor podrían no coincidir: se espera.
    if (nowTime() === "23:59") {
      testInfo.setTimeout(testInfo.timeout + 70_000);
      await new Promise((resolve) => setTimeout(resolve, 61_000));
    }
    await use(todayISO());
  },

  dia: async ({ hoy }, use) => {
    await use((offset) => addDays(hoy, offset));
  },

  page: async ({ page, usuario }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => {
      // WebKit avisa así de las precargas (?_rsc=) que se cancelan al cambiar de página.
      if (/_rsc=[^ ]+ due to access control checks/.test(error.message)) return;
      problems.push(`error en la página: ${error.message}`);
    });
    page.on("dialog", (dialog) => {
      if (dialog.type() === "confirm") return void dialog.accept();
      problems.push(`${dialog.type()} «${dialog.message()}»`);
      void dialog.dismiss();
    });
    await page.exposeFunction("__falloApp", () => problems.push("sale «Algo ha fallado»"));
    await page.addInitScript(() => {
      let pending = false;
      const broken = () => Boolean(document.body?.innerText.includes("Algo ha fallado"));
      new MutationObserver(() => {
        if (pending || !broken()) return;
        pending = true;
        // Solo cuenta si sigue ahí: al irse de la página, las precargas canceladas lo pintan un instante.
        setTimeout(() => {
          pending = false;
          if (broken()) (window as unknown as { __falloApp: () => void }).__falloApp();
        }, 800);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });

    await page.goto("/login");
    await page.getByLabel("Email").fill(usuario.email);
    await page.getByLabel("Contraseña").fill(usuario.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL("/");
    await page.waitForLoadState("networkidle"); // deja terminar las precargas de Hoy

    await use(page);

    if (problems.length) throw new Error(`La página ha fallado: ${problems.join(" · ")}`);
  },
});

export { expect };

// ─── Ayudas de interfaz ─────────────────────────────────────────

/** Mini widget de una cifra (Stat) por su etiqueta: se comprueba con toContainText. */
export const cifra = (page: Page, label: string) =>
  page.locator("span.flex-col").filter({ has: page.getByText(label, { exact: true }) }).filter({ visible: true });

/** El sheet (<dialog>) abierto con ese título. */
export const sheet = (page: Page, title: string) => page.getByRole("dialog", { name: title });

/** El mensaje de error (el anunciador de rutas de Next también es role=alert, pero va vacío). */
export const alerta = (scope: Page | Locator) => scope.getByRole("alert").filter({ hasText: /\S/ });

/** La tarjeta (Section) visible con ese título. */
export const seccion = (page: Page, title: string | RegExp) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: title, exact: typeof title === "string" }) })
    .filter({ visible: true });

/** Navega con la barra inferior (navegación de cliente: «sin recargar»). En el móvil, los módulos cuelgan de «Áreas». */
export async function ir(page: Page, label: "Hoy" | "Estudios" | "Proyectos" | "Contenido" | "Gym") {
  const nav = page.getByRole("navigation", { name: "Navegación principal" }).filter({ visible: true });
  if (label === "Hoy") return nav.getByRole("link", { name: label, exact: true }).click();
  await nav.getByRole("link", { name: "Áreas", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: new RegExp(`^${label}`) }).click();
}

/** Elige un tema en la asignatura y devuelve su panel. */
export async function abrirTema(page: Page, title: string) {
  await page.getByRole("tab", { name: title, exact: true }).click();
  return page.locator("[data-topic-id]").filter({ visible: true });
}

/** El resumen de arriba de Hoy: lo siguiente que toca, las atrasadas o la cuenta atrás. */
export const brote = (page: Page) => page.locator("[data-brote]");

/** Pulsa una pastilla (radio oculto) por su texto, dentro de un sheet. */
export const pastilla = (scope: Page | Locator, label: string) => scope.getByText(label, { exact: true }).click();
