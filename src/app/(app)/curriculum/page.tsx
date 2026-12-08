import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Columns, Section, Skeleton } from "@/components/ui/primitives";
import { screenCache } from "@/lib/cache";
import { AdviceList } from "@/features/curriculum/components/advice-list";
import { ResumeCard } from "@/features/curriculum/components/resume-card";
import { getResumeScreen } from "@/features/curriculum/queries";
import { AskClaude } from "@/features/estudios/components/ask-claude";

export const metadata = { title: "Currículum" };

export default function CurriculumPage() {
  return (
    <>
      <PageHeader title="Currículum" back={{ href: "/", label: "Hoy" }} />
      <Suspense fallback={<Skeleton lines={5} />}>
        <ResumeView />
      </Suspense>
    </>
  );
}

async function ResumeView() {
  "use cache: private";
  screenCache();
  const { userId, resume, advice } = await getResumeScreen();

  return (
    <Columns>
      <div>
        <ResumeCard userId={userId} resume={resume} />
        {resume && (
          <Section title="Pedir a Claude">
            <div className="flex flex-col gap-2">
              <AskClaude kind="cv_review" context={{}} label="Mejorar mi CV" variant="ghost" />
              <AskClaude kind="cv_offer" context={{}} label="Adaptar a una oferta" variant="ghost" />
              <AskClaude kind="cv_learn" context={{}} label="Qué aprender o hacer" variant="ghost" />
            </div>
          </Section>
        )}
      </div>
      {/* Sin CV, la lista solo sale si quedan recomendaciones de uno anterior. */}
      {(resume || advice.length > 0) && (
        <div>
          <AdviceList advice={advice} />
        </div>
      )}
    </Columns>
  );
}
