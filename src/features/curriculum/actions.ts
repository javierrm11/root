"use server";
// STUB de la spec 013 (paso de tests): solo las firmas que usan los tests.
import type { ActionResult } from "@/lib/actions";

export async function saveResume(fd: FormData): Promise<ActionResult> {
  void fd;
  throw new Error("no implementado");
}

export async function deleteResume(): Promise<ActionResult> {
  throw new Error("no implementado");
}
