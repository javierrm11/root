// Campos compartidos del módulo de gym.
import { ChoicePills, Field, FieldRow, Input } from "@/components/ui/field";
import { PHOTO_ANGLES, WEEKDAYS, toOptions } from "@/lib/constants";
import type { Exercise, Routine } from "@/lib/types";
import { SetsEditor, type SetDraft } from "./sets-editor";

const weekdayOptions = WEEKDAYS.map((label, i) => ({ value: String(i), label: label.slice(0, 3) }));

export function RoutineFields({ routine }: { routine?: Routine }) {
  return (
    <>
      <Field label="Nombre">
        <Input name="name" required defaultValue={routine?.name} placeholder="Empuje" />
      </Field>
      <ChoicePills label="Días" name="weekdays" multiple options={weekdayOptions} defaultValues={routine?.weekdays.map(String)} />
      <Field label="Notas">
        <Input name="notes" defaultValue={routine?.notes ?? ""} placeholder="Pecho, hombro y tríceps" />
      </Field>
    </>
  );
}

/** Series de partida de un ejercicio nuevo: tres de 8 repeticiones, sin peso. */
const NEW_SETS: SetDraft[] = [1, 2, 3].map(() => ({ weight: "", reps: "8", kind: "normal" }));

/** Ejercicio de una rutina: su plan serie a serie y el descanso. */
export function RoutineExerciseFields({ exercises, item }: { exercises: Exercise[]; item?: { rest_s: number | null; sets: SetDraft[] } }) {
  return (
    <>
      {!item && (
        <Field label="Ejercicio">
          <Input name="name" required list="exercise-names" placeholder="Press banca" autoComplete="off" />
          <datalist id="exercise-names">
            {exercises.map((e) => (
              <option key={e.id} value={e.name} />
            ))}
          </datalist>
        </Field>
      )}
      <SetsEditor defaultSets={item?.sets ?? NEW_SETS} />
      <Field label="Descanso (segundos)">
        <Input name="rest_s" type="number" inputMode="numeric" min={0} max={900} placeholder="90" defaultValue={item?.rest_s ?? ""} />
      </Field>
    </>
  );
}

export function BodyFields({ today }: { today: string }) {
  return (
    <>
      <FieldRow>
        <Field label="Día">
          <Input name="day" type="date" defaultValue={today} required />
        </Field>
        <Field label="Peso (kg)">
          <Input name="weight_kg" type="number" inputMode="decimal" step="0.1" min={20} max={300} />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Pecho (cm)">
          <Input name="chest_cm" type="number" inputMode="decimal" step="0.5" />
        </Field>
        <Field label="Cintura (cm)">
          <Input name="waist_cm" type="number" inputMode="decimal" step="0.5" />
        </Field>
      </FieldRow>
      <Field label="Brazo (cm)">
        <Input name="arm_cm" type="number" inputMode="decimal" step="0.5" />
      </Field>
    </>
  );
}

export function PhotoFields({ today }: { today: string }) {
  return (
    <>
      <ChoicePills label="Ángulo" name="angle" options={toOptions(PHOTO_ANGLES)} defaultValue="frente" />
      <Field label="Día">
        <Input name="day" type="date" defaultValue={today} required />
      </Field>
    </>
  );
}
