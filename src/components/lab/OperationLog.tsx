"use client";

/**
 * Lab notebook: every operation that led to the present bench, newest first,
 * each with a button to do it again. Undo removes a line, redo brings it back.
 */
import { useState } from "react";
import type { OperationRecord } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { MODEL_ASSUMPTIONS, describeOperation, describeResult } from "@/engines/bench/describe";
import type { ActionResult } from "@/state/workspace-store";

export interface OperationLogProps {
  log: OperationRecord[];
  /** Repeat the operation with this number; the latest one when omitted. */
  onRepeat: (n?: number) => ActionResult;
}

export function OperationLog({ log, onRepeat }: OperationLogProps) {
  const L = useL();
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  /** A refused repeat, shown until the notebook changes. */
  const [refused, setRefused] = useState<ActionResult | null>(null);
  const last = log.at(-1);

  const repeat = (n?: number) => {
    const result = onRepeat(n);
    setRefused(result.ok ? null : result);
  };
  const refusal = refused?.line === (last?.n ?? 0) ? refused : null;

  return (
    <section className="panel p-3 flex flex-col gap-2" aria-labelledby="log-h" data-testid="operation-log">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="log-h" className="text-xs font-semibold text-text-muted shrink-0">
          {L("Lab notebook", "ল্যাব নোটবুক")}
          {log.length > 0 && <span className="font-mono text-text-faint"> · {log.length}</span>}
        </h2>
        <p className="flex-1 min-w-[12rem] text-xs text-text" data-testid="log-latest">
          {last ? (
            describeOperation(last, locale)
          ) : (
            <span className="text-text-faint">
              {L(
                "What you do on the bench is written down here.",
                "বেঞ্চে যা করবেন তা এখানে লেখা থাকবে।",
              )}
            </span>
          )}
        </p>
        <button
          className="btn btn-secondary px-3 text-xs"
          onClick={() => repeat()}
          disabled={!last}
          data-testid="repeat-btn"
        >
          {L("⟳ Repeat last", "⟳ আবার করুন")}
        </button>
        <button
          className="btn btn-ghost px-3 text-xs"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="log-detail"
          data-testid="log-toggle"
        >
          {open ? L("Hide", "লুকান") : L("Show all", "সব দেখুন")}
        </button>
      </div>

      {refusal && (
        <p role="alert" className="text-xs text-rose-300 bg-rose-500/10 rounded-md px-2 py-1.5" data-testid="log-error">
          {L("Could not repeat: ", "আবার করা যায়নি: ")}
          {describeResult(refusal, locale)}
        </p>
      )}

      {open && (
        <div id="log-detail" className="flex flex-col gap-3">
          {log.length > 0 && (
            <ol className="flex flex-col gap-1 max-h-56 overflow-y-auto" data-testid="log-list">
              {[...log].reverse().map((r) => (
                <li
                  key={r.n}
                  className="flex items-center gap-2 rounded-md bg-bg/60 border border-border px-2 py-1 text-xs"
                >
                  <span className="font-mono text-text-faint shrink-0">{r.n}.</span>
                  <span className="flex-1 text-text-muted">{describeOperation(r, locale)}</span>
                  <button
                    className="btn btn-ghost px-2 text-xs shrink-0"
                    onClick={() => repeat(r.n)}
                    aria-label={L(`Repeat operation ${r.n}`, `${r.n} নম্বর কাজটি আবার করুন`)}
                  >
                    ⟳
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div>
            <h3 className="text-xs font-semibold text-text-muted mb-1">
              {L("How this lab models handling", "এই ল্যাবে কাজগুলো যেভাবে মডেল করা হয়")}
            </h3>
            <ul className="list-disc pl-4 text-[11px] text-text-faint flex flex-col gap-0.5" data-testid="model-assumptions">
              {MODEL_ASSUMPTIONS.map((a) => (
                <li key={a.en}>{a[locale]}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
