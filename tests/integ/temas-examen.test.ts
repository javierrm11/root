// Temas de cada examen (spec 010): se guardan y validan, y «Cuándo empezar», el % del examen,
// «Toca estudiar» y «Reorganizar lo atrasado» cuentan solo los temas que entran.
import { afterAll, describe, expect, it } from "vitest";
import { deleteTopic, rescheduleStudyPlan, saveExam, setMastery } from "@/features/estudios/actions";
import { startAdvice } from "@/features/estudios/logic";
import { getExamsView, getNextExam, getPriorityTopics, getSubjectDetail } from "@/features/estudios/queries";
import { addDays, todayISO } from "@/lib/dates";
import { runAsUser } from "@/lib/supabase/owner";
import { form } from "../support/next";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

/** Lo que el plan fija que lleva cada examen en getSubjectDetail y en getExamsView().upcoming. */
type ExamTopicsRead = { topics: Array<{ id: string; title: string }>; allTopics: boolean };

const users: TestUser[] = [];
afterAll(async () => {
  await Promise.all(users.map((u) => deleteTestUser(u)));
});

/** Cada test con su usuario: getNextExam y getPriorityTopics miran todos los exámenes de la cuenta. */
async function setup(topicCount: number, name = "Asignatura") {
  const user = await createTestUser("temas-examen");
  users.push(user);
  const insert = async (table: string, fields: Record<string, unknown>) => {
    const { data, error } = await user.db.from(table).insert(fields).select().single();
    if (error) throw new Error(`No se pudo crear ${table}: ${error.message}`);
    return data as { id: string } & Record<string, unknown>;
  };
  const subject = await insert("subjects", { name });
  const topics: Array<{ id: string; title: string }> = [];
  for (let i = 0; i < topicCount; i++) {
    const t = await insert("topics", { subject_id: subject.id, title: `Tema ${i + 1}`, position: i });
    topics.push({ id: t.id, title: `Tema ${i + 1}` });
  }
  return {
    user,
    subject,
    topics,
    insert,
    as: <T>(fn: () => Promise<T>) => runAsUser(user.email, fn),
    exam: (exam_date: string, kind: string, topic_ids: string[]) => insert("exams", { subject_id: subject.id, exam_date, kind, topic_ids }),
  };
}

const today = () => todayISO();

describe("guardar los temas de un examen (CA-10)", () => {
  it("CA-10: guarda el tema marcado; con un tema de otra asignatura falla y no guarda nada", async () => {
    const { user, subject, topics, insert, as } = await setup(2);
    const [a, b] = topics;
    const other = await insert("subjects", { name: "Otra" });
    const foreign = await insert("topics", { subject_id: other.id, title: "De otra" });
    const exams = async (title: string) => (await user.db.from("exams").select("*").eq("title", title)).data ?? [];

    expect(await as(() => saveExam(null, form({ subject_id: subject.id, exam_date: addDays(today(), 10), kind: "parcial", title: "Con A", topic_ids: a.id })))).toBeUndefined();
    const [saved] = await exams("Con A");
    expect(saved.topic_ids).toEqual([a.id]);

    const result = await as(() =>
      saveExam(null, form({ subject_id: subject.id, exam_date: addDays(today(), 12), kind: "parcial", title: "Con ajeno", topic_ids: `${a.id},${foreign.id}` })),
    );
    expect(result).toEqual({ error: expect.stringMatching(/^El tema .+ no es de esta asignatura$/) });
    expect(await exams("Con ajeno")).toEqual([]);

    // Las casillas del formulario mandan la clave repetida: se guardan las dos.
    const fd = form({ subject_id: subject.id, exam_date: addDays(today(), 14), kind: "final", title: "Con A y B" });
    fd.append("topic_ids", a.id);
    fd.append("topic_ids", b.id);
    expect(await as(() => saveExam(null, fd))).toBeUndefined();
    const [both] = await exams("Con A y B");
    expect([...both.topic_ids].sort()).toEqual([a.id, b.id].sort());

    // Al editar sin marcar ninguno, no queda ninguno (entran todos).
    expect(await as(() => saveExam(both.id, form({ subject_id: subject.id, exam_date: both.exam_date, kind: "final", title: "Con A y B" })))).toBeUndefined();
    expect((await exams("Con A y B"))[0].topic_ids).toEqual([]);
  });
});

describe("cálculos con los temas del examen (CA-11, CA-12, CA-13)", () => {
  it("CA-11: un parcial con los temas dominados aconseja solo repasar y su % es 100", async () => {
    const { topics, as, exam } = await setup(4);
    const [t1, t2] = topics;
    for (const t of [t1, t2]) expect(await as(() => setMastery(t.id, 5))).toBeUndefined();
    const parcial = await exam(addDays(today(), 10), "parcial", [t1.id, t2.id]);

    const view = await as(() => getExamsView());
    const upcoming = view.upcoming.find((e) => e.id === parcial.id) as (typeof view.upcoming)[number] & ExamTopicsRead;
    expect(upcoming.masteries).toEqual([5, 5]);
    expect(startAdvice(view.today, upcoming.exam_date, upcoming.masteries)).toBe("Lo tienes dominado: solo repasa");
    expect(upcoming.topics.map((t) => t.title)).toEqual(["Tema 1", "Tema 2"]);
    expect(upcoming.allTopics).toBe(false);

    const next = await as(() => getNextExam());
    expect(next).toMatchObject({ id: parcial.id, pct: 100 });
  });

  it("CA-12: cada tema usa el examen próximo más cercano que lo incluye", async () => {
    const { topics, as, exam } = await setup(4);
    const [t1, t2, t3, t4] = topics;
    await exam(addDays(today(), 5), "parcial", [t1.id, t2.id]);
    await exam(addDays(today(), 30), "final", []);

    const priority = await as(() => getPriorityTopics(10));
    const days = Object.fromEntries(priority.map((p) => [p.id, p.examDays]));
    expect(days).toEqual({ [t1.id]: 5, [t2.id]: 5, [t3.id]: 30, [t4.id]: 30 });
  });

  it("CA-13: un tema que no entra en ningún examen próximo no sale en Toca estudiar", async () => {
    const { topics, as, exam } = await setup(4);
    await exam(addDays(today(), 7), "parcial", [topics[0].id]);

    const priority = await as(() => getPriorityTopics(10));
    expect(priority.map((p) => p.id)).toEqual([topics[0].id]);
  });
});

describe("reorganizar lo atrasado con los temas del examen (apoyo de CA-14)", () => {
  it("CA-14: la tarea atrasada del tema 3 pasa más allá del parcial, antes del final", async () => {
    const { subject, topics, insert, as, exam, user } = await setup(4);
    const [t1, t2, t3] = topics;
    const parcial = addDays(today(), 1);
    const final = addDays(today(), 20);
    await exam(parcial, "parcial", [t1.id, t2.id]);
    await exam(final, "final", []);
    // Hoy y mañana ya tienen carga: con la regla de la asignatura (parcial mañana) se quedaría hoy.
    for (const day of [today(), today(), parcial, parcial]) await insert("study_tasks", { day, title: "Ocupado", subject_id: subject.id });
    const task = await insert("study_tasks", { day: addDays(today(), -2), title: "Atrasada del tema 3", subject_id: subject.id, topic_id: t3.id });

    expect(await as(() => rescheduleStudyPlan())).toEqual({ movidas: 1 });
    const { data } = await user.db.from("study_tasks").select("day").eq("id", task.id).single();
    expect(data!.day > parcial).toBe(true);
    expect(data!.day < final).toBe(true);
  });
});

describe("borrar un tema marcado en un examen (CA-15)", () => {
  it("CA-15: el examen se queda con los demás y, sin ninguno, con todos", async () => {
    const { subject, topics, as, exam } = await setup(3);
    const [a, b, c] = topics;
    const parcial = await exam(addDays(today(), 10), "parcial", [a.id, b.id]);

    const read = async () => {
      const [detail, view] = await Promise.all([as(() => getSubjectDetail(subject.id)), as(() => getExamsView())]);
      const inDetail = detail.exams.find((e) => e.id === parcial.id) as (typeof detail.exams)[number] & ExamTopicsRead;
      const inView = view.upcoming.find((e) => e.id === parcial.id) as (typeof view.upcoming)[number] & ExamTopicsRead;
      const shape = (e: ExamTopicsRead) => ({ ids: e.topics.map((t) => t.id), all: e.allTopics });
      expect(shape(inView)).toEqual(shape(inDetail));
      return shape(inDetail);
    };

    expect(await read()).toEqual({ ids: [a.id, b.id], all: false });
    expect(await as(() => deleteTopic(a.id))).toBeUndefined();
    expect(await read()).toEqual({ ids: [b.id], all: false });
    expect(await as(() => deleteTopic(b.id))).toBeUndefined();
    expect(await read()).toEqual({ ids: [c.id], all: true });
  });
});
