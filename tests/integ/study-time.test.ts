// Tiempo de estudio (spec 005): latidos, cronómetro, borrado y separación de cuentas.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTimer, stopTimer, studyBeat } from "@/features/estudios/time-actions";
import { getStudyTime } from "@/features/estudios/time-queries";
import { runAsUser } from "@/lib/supabase/owner";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("time-a"), createTestUser("time-b")]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);

async function target(user: TestUser) {
  const subject = await insertMinimal(user.db, "subjects");
  const { data } = await user.db.from("topics").insert({ subject_id: subject.id, title: "T" }).select("id").single();
  return { subject: subject.id, topic: data!.id as string };
}
const rows = async (user: TestUser, subject: string) =>
  (await user.db.from("study_sessions").select("*").eq("subject_id", subject).order("started_at")).data!;

describe("latidos (CA-4, CA-6, CA-11, CA-12)", () => {
  it("suman en el mismo registro, se recortan y al volver se acumulan", async () => {
    const { subject, topic } = await target(a);
    const visit = randomUUID();
    await as(a, () => studyBeat(visit, subject, topic, 30));
    await as(a, () => studyBeat(visit, subject, topic, 3600));
    await as(a, () => studyBeat(visit, subject, topic, -5));
    await as(a, () => studyBeat(randomUUID(), subject, topic, 20));
    expect((await rows(a, subject)).map((r) => r.seconds).sort((x, y) => x - y)).toEqual([20, 90]);
    expect((await as(a, getStudyTime)).byTopic.get(topic)).toBe(110);

    await a.db.from("topics").delete().eq("id", topic);
    expect((await as(a, getStudyTime)).bySubject.get(subject)).toBe(110);
    await a.db.from("subjects").delete().eq("id", subject);
    expect(await rows(a, subject)).toEqual([]);
  });

  it("B no puede sumar ni ver el tiempo de A", async () => {
    const { subject, topic } = await target(a);
    const visit = randomUUID();
    await as(a, () => studyBeat(visit, subject, topic, 10));
    expect(await as(b, () => studyBeat(visit, subject, topic, 30))).toEqual({ error: "Asignatura no encontrada" });
    expect(await as(b, () => startTimer(subject, topic))).toEqual({ error: "Asignatura no encontrada" });
    expect((await b.db.from("study_sessions").select("id")).data).toEqual([]);
    expect((await rows(a, subject))[0].seconds).toBe(10);
  });
});

describe("cronómetro (CA-7, CA-8, CA-9)", () => {
  it("solo hay uno, lo automático no suma y al parar guarda el tiempo con tope", async () => {
    const user = await createTestUser("timer");
    try {
      const first = await target(user);
      const second = await target(user);
      await as(user, () => startTimer(first.subject, null));
      await as(user, () => studyBeat(randomUUID(), first.subject, null, 30));
      expect(await rows(user, first.subject)).toHaveLength(1);

      const ago = new Date(Date.now() - 90_000).toISOString();
      await user.db.from("study_sessions").update({ started_at: ago }).eq("subject_id", first.subject);
      await as(user, () => startTimer(second.subject, second.topic));
      const [closed] = await rows(user, first.subject);
      expect(closed.ended_at).not.toBeNull();
      expect(closed.seconds).toBeGreaterThanOrEqual(90);
      expect(closed.seconds).toBeLessThan(150);

      await user.db.from("study_sessions").update({ started_at: "2020-01-01T00:00:00Z" }).eq("subject_id", second.subject);
      await as(user, stopTimer);
      expect((await rows(user, second.subject))[0]).toMatchObject({ seconds: 4 * 3600, source: "manual", topic_id: second.topic });
      expect((await as(user, getStudyTime)).timer).toBeNull();
    } finally {
      await deleteTestUser(user);
    }
  });
});
