import { redirect } from "next/navigation";

/** La ruta de la spec 013: se mantiene para los enlaces, avisos y marcadores que ya existen. */
export default function CurriculumPage() {
  redirect("/empleo/curriculum");
}
