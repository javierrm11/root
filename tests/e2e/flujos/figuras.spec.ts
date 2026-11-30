// Las figuras salen en la guía y en la tanda (spec 004, CA-7 y CA-8).
import { createCanvas } from "@napi-rs/canvas";
import { randomUUID } from "node:crypto";
import { expect, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("la figura sale en la guía y en el ejercicio; la que falta se lee como texto", async ({ page, sembrar, usuario }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });
  const figure = randomUUID();
  const markdown = `![Grafo de ejemplo](figura:${figure})\n\n![Figura perdida](figura:${randomUUID()})`;
  const type = await sembrar("exercise_types", { topic_id: topic.id, name: "Kruskal", guide: markdown });
  const path = `${usuario.id}/figuras/${figure}.png`;
  await usuario.db.storage.from("files").upload(path, createCanvas(40, 20).toBuffer("image/png"), { contentType: "image/png" });
  await sembrar("study_figures", { id: figure, exercise_type_id: type.id, storage_path: path, description: "Grafo de ejemplo", source: "dibujo" });
  const set = await sembrar("practice_sets", { exercise_type_id: type.id, mode: "desarrollo" });
  await sembrar("practice_items", { set_id: set.id, question: markdown, solution: "Ya" });

  for (const url of [`/estudios/ejercicio/${type.id}`, `/estudios/practica/${set.id}`]) {
    await page.goto(url);
    const image = page.getByRole("img", { name: "Grafo de ejemplo" });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(40);
    await expect(page.getByText("[Figura perdida]")).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
});
