import { describe, expect, it } from "vitest";
import type { VideoStage } from "@/lib/constants";
import type { Video } from "@/lib/types";
import { nextStage, nextTask, tasksOn } from "./logic";

const video = (id: string, stage: VideoStage, dates: Partial<Video> = {}) =>
  ({ id, stage, record_date: "2026-12-01", edit_date: "2026-12-02", publish_date: "2026-12-03", ...dates }) as Video;

describe("pipeline de vídeos (CA-25)", () => {
  it("nextStage sigue el orden del pipeline", () => {
    expect(nextStage("guion")).toBe("grabar");
    expect(nextStage("grabar")).toBe("editar");
    expect(nextStage("editar")).toBe("programado");
    expect(nextStage("programado")).toBe("publicado");
    expect(nextStage("publicado")).toBeNull();
  });

  it("nextTask devuelve la tarea que toca en cada fase, con su fecha", () => {
    const expected: Record<VideoStage, [string, string]> = {
      guion: ["record_date", "2026-12-01"],
      grabar: ["record_date", "2026-12-01"],
      editar: ["edit_date", "2026-12-02"],
      programado: ["publish_date", "2026-12-03"],
      publicado: ["publish_date", "2026-12-03"],
    };
    for (const [stage, [key, date]] of Object.entries(expected)) {
      expect(nextTask(video("v", stage as VideoStage))).toMatchObject({ key, date });
    }
  });

  it("tasksOn devuelve solo las tareas de ese día", () => {
    const a = video("a", "guion");
    const b = video("b", "editar", { record_date: null, edit_date: "2026-12-01", publish_date: null });
    const result = tasksOn([a, b], "2026-12-01").map(({ video, task }) => [video.id, task.key]);
    expect(result).toEqual([
      ["a", "record_date"],
      ["b", "edit_date"],
    ]);
  });
});
