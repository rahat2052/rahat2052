"use client";

/**
 * My Experiments — reopen, report, or delete locally saved sessions.
 * All data lives in this browser (IndexedDB); nothing leaves the device.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";
import {
  listSavedExperiments,
  deleteSavedExperiment,
} from "@/services/storage";
import { useLabStore } from "@/state/lab-store";
import { useWorkspace } from "@/state/workspace-store";
import type { SavedExperiment } from "@/domain/types";

export default function MyExperimentsPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const restoreSession = useLabStore((s) => s.restoreSession);
  const loadWorkspace = useWorkspace((s) => s.loadWorkspace);

  const [items, setItems] = useState<SavedExperiment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    listSavedExperiments()
      .then((all) =>
        setItems([...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      )
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleOpen = useCallback(
    (exp: SavedExperiment) => {
      restoreSession(exp);
      if (exp.workspace) loadWorkspace(exp.workspace);
      router.push("/lab");
    },
    [restoreSession, loadWorkspace, router],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteSavedExperiment(id);
      refresh();
    },
    [refresh],
  );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("saved.title")}</h1>
          <p className="text-sm text-text-muted mt-1">
            Stored in your browser only — no account, no server.
          </p>
        </div>
        <Link href="/lab" className="btn btn-primary">
          {t("home.ctaLab")}
        </Link>
      </div>

      {error && (
        <p className="panel p-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {items === null && (
        <p className="panel p-6 text-center text-text-muted">{t("common.loading")}</p>
      )}

      {items !== null && items.length === 0 && (
        <div className="panel p-8 text-center space-y-3">
          <p className="text-text-muted">{t("saved.empty")}</p>
          <Link href="/lab" className="btn btn-secondary inline-flex">
            {t("home.ctaLab")}
          </Link>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <ul className="space-y-2.5">
          {items.map((exp) => (
            <li key={exp.id} className="panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold truncate">{exp.name}</h2>
                  <p className="text-xs text-text-faint font-mono mt-0.5 break-all">{exp.id}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
                    <span>
                      {t("report.generated")}: {new Date(exp.updatedAt).toLocaleString(locale)}
                    </span>
                    {exp.templateId && <span className="badge badge-muted">{exp.templateId}</span>}
                    {exp.result && (
                      <span
                        className={`badge ${
                          exp.result.validationStatus === "validated"
                            ? "badge-success"
                            : exp.result.validationStatus === "not-modeled"
                              ? "badge-caution"
                              : "badge-accent"
                        }`}
                      >
                        {exp.result.validationStatus}
                      </span>
                    )}
                    {exp.result?.balancedEquation && (
                      <span className="font-mono">{exp.result.balancedEquation}</span>
                    )}
                  </div>
                  {exp.notes.length > 0 && (
                    <p className="text-xs text-text-faint mt-1.5 truncate">
                      note: {exp.notes[exp.notes.length - 1]}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary !min-h-9"
                    onClick={() => handleOpen(exp)}
                  >
                    {t("saved.open")}
                  </button>
                  <Link href={`/report/${exp.id}`} className="btn btn-secondary !min-h-9">
                    {t("saved.report")}
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost !min-h-9 text-danger"
                    onClick={() => handleDelete(exp.id)}
                    aria-label={`${t("saved.delete")} ${exp.name}`}
                  >
                    {t("saved.delete")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
