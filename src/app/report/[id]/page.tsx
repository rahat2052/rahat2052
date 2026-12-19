import { Suspense } from "react";
import { ReportView } from "@/components/report/ReportView";

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportView id={id} />;
}

export default function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="panel p-8 text-center text-text-muted">Loading…</div>}
    >
      <Report params={params} />
    </Suspense>
  );
}
