import { Suspense } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { ContactsView } from "@/features/proyectos/components/contacts-view";
import { contactKind } from "@/features/proyectos/contacts";

export const metadata = { title: "Contactos" };

type SearchParams = Promise<{ ver?: string }>;

export default function ContactosPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <Contacts searchParams={searchParams} />
    </Suspense>
  );
}

async function Contacts({ searchParams }: { searchParams: SearchParams }) {
  const { ver } = await searchParams;
  return <ContactsView kind={contactKind(ver)} />;
}
