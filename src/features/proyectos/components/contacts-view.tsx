import { screenCache } from "@/lib/cache";
import { ActionButton } from "@/components/ui/action-button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormSheet } from "@/components/ui/form-sheet";
import { Chip, EmptyState, LinkPills, Stat, StatRow } from "@/components/ui/primitives";
import { CONTACT_KINDS, keysOf, type ContactKind } from "@/lib/constants";
import { formatShortDay } from "@/lib/dates";
import { isHttpUrl } from "@/features/empleo/logic";
import { deleteRow } from "@/features/common/actions";
import { contactToClient, logCall, saveContact, setContactStage } from "../contacts-actions";
import { auditPrompt, meetingFormText, nextStage, stageOf } from "../contacts";
import { getContactsScreen, type ContactRow } from "../queries";
import { ContactFields } from "./contact-fields";

/** Empresa › Contactos (spec 022): a quién llamar, en qué fase está y cuántas llamadas van esta semana. */
export async function ContactsView({ kind }: { kind: ContactKind }) {
  "use cache: private";
  screenCache();
  const { today, contacts, counts, stats } = await getContactsScreen(kind);

  return (
    <>
      <LinkPills items={keysOf(CONTACT_KINDS).map((k) => ({ href: `?ver=${k}`, label: `${CONTACT_KINDS[k].label} · ${counts[k]}`, active: k === kind }))} />
      <StatRow>
        <Stat value={stats.calls} label="Llamadas esta semana" accent />
        <Stat value={stats.meetings} label={kind === "venta" ? "En reunión o más" : "Entrevistas"} />
        <Stat value={stats.toCall} label="Por llamar" />
      </StatRow>

      {!contacts.length && (
        <EmptyState icon="company" title="Sin contactos todavía">
          {kind === "venta" ? "Apunta los negocios a los que vas a llamar para venderles." : "Apunta las empresas a las que vas a llamar para pedir trabajo."}
        </EmptyState>
      )}

      <div className="border-b border-line">
        {contacts.map((contact) => (
          <ContactCard key={contact.id} contact={contact} today={today} />
        ))}
      </div>

      <FormSheet title="Nuevo contacto" trigger={{ label: "Añadir contacto", icon: "plus", variant: "drop" }} action={saveContact.bind(null, null)} submitLabel="Guardar">
        <ContactFields kind={kind} />
      </FormSheet>
    </>
  );
}

const link = "inline-flex min-h-11 items-center text-[13px] font-semibold text-acc";

function ContactCard({ contact, today }: { contact: ContactRow; today: string }) {
  const stage = stageOf(contact);
  const next = nextStage(contact);
  const due = contact.next_call !== null && contact.next_call <= today;

  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className="flex min-h-16 items-center gap-3 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{contact.name}</span>
          <span className="block text-[13px] text-muted">
            {contact.next_call ? `${due ? "Toca llamar" : "Llamar"} el ${formatShortDay(contact.next_call)}` : (contact.phone ?? "Sin teléfono")}
          </span>
        </span>
        <Chip tone={stage.tone}>{stage.label}</Chip>
      </summary>
      <div className="flex flex-col gap-2.5 pb-4">
        <div className="rounded-2xl bg-surface-2 p-3.5">
          <p className="text-[13px] font-bold text-muted">Qué hacer ahora</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {stage.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {contact.phone && (
            <a href={`tel:${contact.phone}`} className={link}>
              Llamar al {contact.phone}
            </a>
          )}
          {contact.web && isHttpUrl(contact.web) && (
            <a href={contact.web} target="_blank" rel="noopener noreferrer" className={link}>
              Ver web
            </a>
          )}
          <span className="text-[13px] text-muted">
            {contact.calls ? `${contact.calls} llamadas · última el ${formatShortDay(contact.lastCall!)}` : "Sin llamadas"}
          </span>
        </div>

        {contact.notes && <p className="text-[13px] whitespace-pre-line text-muted">{contact.notes}</p>}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ActionButton action={logCall.bind(null, contact.id)} className="h-11 rounded-full bg-accent px-4 text-sm font-semibold text-ink">
            Llamada hecha
          </ActionButton>
          {next && (
            <ActionButton action={setContactStage.bind(null, contact.id, next.key)} className={link}>
              Pasar a {next.label}
            </ActionButton>
          )}
          {contact.kind === "venta" && contact.stage === "reunion" && <CopyButton value={meetingFormText(contact.name)} label="Copiar formulario" />}
          {contact.kind === "venta" && contact.stage === "auditoria" && <CopyButton value={auditPrompt(contact)} label="Pedir auditoría a Claude" />}
          {contact.kind === "venta" && contact.stage === "cliente" && (
            <ActionButton action={contactToClient.bind(null, contact.id)} className={link}>
              Añadir a Clientes
            </ActionButton>
          )}
          <FormSheet title="Editar contacto" trigger={{ label: "Editar" }} action={saveContact.bind(null, contact.id)}>
            <ContactFields contact={contact} />
          </FormSheet>
          <ActionButton action={deleteRow.bind(null, "contacts", contact.id)} confirm={`¿Borrar «${contact.name}»?`} className="min-h-11 text-[13px] font-semibold text-muted">
            Borrar
          </ActionButton>
        </div>
      </div>
    </details>
  );
}
