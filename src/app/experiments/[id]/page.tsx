import { Suspense } from "react";
import { ExperimentDetail } from "@/components/experiments/ExperimentDetail";

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExperimentDetail id={id} />;
}

export default function ExperimentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="panel p-8 text-center text-text-muted">Loading…</div>}
    >
      <Detail params={params} />
    </Suspense>
  );
}
