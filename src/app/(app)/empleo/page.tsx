import { redirect } from "next/navigation";

/** /empleo lleva a la pestaña Currículum. */
export default function EmpleoPage() {
  redirect("/empleo/curriculum");
}
