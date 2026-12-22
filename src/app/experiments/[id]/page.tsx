import { notFound } from "next/navigation";
import { ExperimentDetail } from "@/components/experiments/ExperimentDetail";
import { EXPERIMENT_BY_ID } from "@/data/experiments";

/**
 * Phase-7 audit fix: unknown experiment ids must produce a real HTTP 404.
 * The id is resolved (and validated) before any response starts, so
 * notFound() runs in time to set the status — awaiting `params` outside a
 * Suspense boundary keeps this route fully request-rendered instead of
 * streaming a 200 shell first (see Next.js "Status codes" + streaming).
 */
export const instant = false; // blocking route: params resolve before response starts

export default async function ExperimentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!EXPERIMENT_BY_ID[id]) notFound();
  return <ExperimentDetail id={id} />;
}
