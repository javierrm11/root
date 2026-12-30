import "server-only";
import { invalid, mutate, type ActionResult } from "@/lib/actions";
import { notify } from "@/lib/notify";
import { must, requireUser, type Db, type UserCtx } from "@/lib/supabase/server";
import type { SocialPost } from "@/lib/types";
import { bulkSchedule, MAX_LATE_MS, publishInstant, scheduleError, STALE_CLAIM_MS, TOO_LATE, UNKNOWN_RESULT } from "./linkedin-publish-logic";

// Publicar solo en una red (specs 023 y 026): lo común a LinkedIn e Instagram. Regla de oro: un post se RESERVA
// (claimed_at) antes de llamar a la red y no se reintenta solo, así que nunca sale dos veces.

/** Fallo de una publicación. `unknown`: no se sabe si la red llegó a crearla. */
export class PublishError extends Error {
  constructor(
    message: string,
    readonly unknown = false,
  ) {
    super(message);
  }
}

export type Channel<P extends SocialPost> = {
  /** «LinkedIn», «Instagram». */
  label: string;
  table: "linkedin_posts" | "instagram_posts";
  /** Pestaña que abren los avisos. */
  url: string;
  /** Hasta cuándo vale el permiso para programar (null sin conectar). */
  validUntil: () => Promise<string | null>;
  /** Publica el post y devuelve lo que hay que guardar de él (su enlace o su id). Lanza PublishError. */
  send: (post: P, ctx: UserCtx) => Promise<Record<string, unknown>>;
  /** Lo que `send` guarda, vacío: para cuando se marca como pendiente. */
  clear: Record<string, null>;
};

const NOT_AVAILABLE = "Este post ya está publicado o se está publicando";

/** Las reservas anteriores a este instante se dan por perdidas. */
const staleBefore = (now = new Date()) => new Date(now.getTime() - STALE_CLAIM_MS).toISOString();

export function createPublisher<P extends SocialPost>({ label, table, url, validUntil, send, clear }: Channel<P>) {
  /** Un aviso que falla no puede estropear la publicación. */
  const tell = (supabase: Db, title: string, body: string) => notify(supabase, { kind: "contenido", title, body, url }).catch(() => {});
  const failed = `No se publicó en ${label}`;
  const reconnect = `Vuelve a conectar ${label} en Ajustes`;

  /** Suelta la reserva caducada de un post para que el usuario pueda volver a programarlo o publicarlo. */
  const releaseStaleClaim = (supabase: Db, id: string) => supabase.from(table).update({ claimed_at: null }).eq("id", id).lt("claimed_at", staleBefore());

  /** Apunta la hora de salida si el post sigue libre (ni publicado ni publicándose); si no, `data` es null. */
  const markScheduled = (supabase: Db, id: string, instant: Date) =>
    supabase
      .from(table)
      .update({ scheduled_at: instant.toISOString(), publish_error: null })
      .eq("id", id)
      .is("published_at", null)
      .is("claimed_at", null)
      .select("id")
      .maybeSingle();

  /**
   * Publica un post YA RESERVADO y apunta el resultado. No lanza: el fallo queda en el post (publish_error),
   * deja de estar programado y llega un aviso.
   */
  async function publishClaimed(post: P): Promise<boolean> {
    const ctx = await requireUser();
    const { supabase } = ctx;
    try {
      const saved = await send(post, ctx);
      // Ya está en la red: si apuntarlo falla, el post sale como «mira tu perfil».
      const { error } = await supabase
        .from(table)
        .update({ ...saved, published_at: new Date().toISOString(), scheduled_at: null, claimed_at: null, publish_error: null })
        .eq("id", post.id);
      if (error) throw new PublishError(UNKNOWN_RESULT, true);
      await tell(supabase, `Publicado en ${label}`, `«${post.title}»`);
      return true;
    } catch (error) {
      // `send` marca sus cortes como `unknown`; cualquier otro fallo es de antes de publicar.
      const reason = !(error instanceof PublishError) ? `No se pudo conectar con ${label}` : error.unknown ? UNKNOWN_RESULT : error.message.slice(0, 300);
      await supabase.from(table).update({ scheduled_at: null, claimed_at: null, publish_error: reason }).eq("id", post.id);
      await tell(supabase, failed, `«${post.title}»: ${reason}`);
      return false;
    }
  }

  /** La pasada del programador para un usuario: los programados cuya hora ha llegado. */
  async function publishDue(now = new Date()) {
    const { supabase } = await requireUser();
    const nowIso = now.toISOString();
    const result = { publicados: 0, fallidos: 0 };

    // Publicaciones que se quedaron a medias: no se repiten, se le pide al usuario que mire su perfil.
    const lost = await supabase
      .from(table)
      .update({ scheduled_at: null, claimed_at: null, publish_error: UNKNOWN_RESULT })
      .is("published_at", null)
      .lt("claimed_at", staleBefore(now))
      .select("title")
      .then(must<Array<{ title: string }>>);
    // Los que llegan demasiado tarde (el programador ha estado parado) tampoco salen.
    const late = await supabase
      .from(table)
      .update({ scheduled_at: null, publish_error: TOO_LATE })
      .is("published_at", null)
      .is("claimed_at", null)
      .lt("scheduled_at", new Date(now.getTime() - MAX_LATE_MS).toISOString())
      .select("title")
      .then(must<Array<{ title: string }>>);
    for (const { title } of lost) await tell(supabase, failed, `«${title}»: ${UNKNOWN_RESULT}`);
    for (const { title } of late) await tell(supabase, failed, `«${title}»: ${TOO_LATE}`);
    result.fallidos = lost.length + late.length;

    const due = await supabase
      .from(table)
      .select("id")
      .is("published_at", null)
      .is("claimed_at", null)
      .lte("scheduled_at", nowIso)
      .order("scheduled_at")
      .then(must<Array<{ id: string }>>);
    for (const { id } of due) {
      // La reserva es atómica y vuelve a mirar las condiciones: otra pasada, o una edición, la dejan sin fila.
      const claimed = await supabase
        .from(table)
        // La hora de verdad y no la de la pasada: con varios posts lentos, el último no puede nacer ya caducado.
        .update({ claimed_at: new Date(Math.max(now.getTime(), Date.now())).toISOString(), publish_error: null })
        .eq("id", id)
        .is("published_at", null)
        .is("claimed_at", null)
        .lte("scheduled_at", nowIso)
        .select("*")
        .maybeSingle()
        .then(must<P | null>);
      if (!claimed) continue;
      if (await publishClaimed(claimed)) result.publicados++;
      else result.fallidos++;
    }
    return result;
  }

  /** «Programar»: se publicará solo el día y la hora del post. */
  const schedule = (id: string): Promise<ActionResult> =>
    mutate(async ({ supabase }) => {
      const post = await supabase.from(table).select("publish_date, publish_time").eq("id", id).maybeSingle().then(must<Pick<P, "publish_date" | "publish_time"> | null>);
      if (!post) return invalid("Post no encontrado");
      const instant = publishInstant(post.publish_date, post.publish_time);
      const problem = scheduleError(await validUntil(), instant, new Date(), label);
      if (problem) return invalid(problem);
      await releaseStaleClaim(supabase, id);
      const updated = await markScheduled(supabase, id, instant);
      if (updated.error) return { error: updated.error };
      if (!updated.data) return invalid(NOT_AVAILABLE);
    });

  /**
   * «Programar todas»: cada post sale solo su día y a su hora. Recibe los ids que el usuario tenía en pantalla, para no
   * programar uno que Claude haya guardado después y que aún no ha visto.
   */
  const scheduleMany = (ids: string[]): Promise<ActionResult> =>
    mutate(async ({ supabase }) => {
      const [posts, until] = await Promise.all([supabase.from(table).select("*").in("id", ids).then(must<P[]>), validUntil()]);
      if (!until || new Date(until).getTime() <= Date.now()) return invalid(reconnect);
      const { ready } = bulkSchedule(posts, until);
      if (!ready.length) return invalid("No hay publicaciones que programar");
      const results = await Promise.all(ready.map((p) => markScheduled(supabase, p.id, publishInstant(p.publish_date, p.publish_time))));
      const errors = results.filter((r) => r.error).length;
      if (errors) return invalid(`No se pudieron programar ${errors} de ${ready.length}. Recarga la pantalla y vuelve a intentarlo`);
    });

  const unschedule = (id: string): Promise<ActionResult> => mutate(({ supabase }) => supabase.from(table).update({ scheduled_at: null }).eq("id", id).is("published_at", null));

  /** «Publicar ahora». Si la red falla no devuelve error: el motivo queda en la tarjeta y llega el aviso. */
  const publishNow = (id: string): Promise<ActionResult> =>
    mutate(async ({ supabase }) => {
      const until = await validUntil();
      if (!until || new Date(until).getTime() <= Date.now()) return invalid(reconnect);
      await releaseStaleClaim(supabase, id);
      const claimed = await supabase
        .from(table)
        .update({ claimed_at: new Date().toISOString(), publish_error: null })
        .eq("id", id)
        .is("published_at", null)
        .is("claimed_at", null)
        .select("*")
        .maybeSingle()
        .then(must<P | null>);
      if (!claimed) return invalid(NOT_AVAILABLE);
      await publishClaimed(claimed);
    });

  /** Marca el post como publicado (ahora) o lo vuelve a pendiente. */
  const setPublished = (id: string, done: boolean): Promise<ActionResult> =>
    mutate(({ supabase }) =>
      supabase
        .from(table)
        .update({ published_at: done ? new Date().toISOString() : null, scheduled_at: null, claimed_at: null, publish_error: null, ...(done ? {} : clear) })
        .eq("id", id),
    );

  /** Quita el permiso guardado y la programación de lo pendiente. */
  const disconnect = (accounts: "linkedin_accounts" | "instagram_accounts"): Promise<ActionResult> =>
    mutate(async ({ supabase, userId }) => {
      const posts = await supabase.from(table).update({ scheduled_at: null }).is("published_at", null).not("scheduled_at", "is", null);
      if (posts.error) return { error: posts.error };
      return supabase.from(accounts).delete().eq("user_id", userId);
    });

  return { publishDue, schedule, scheduleMany, unschedule, publishNow, setPublished, disconnect };
}
