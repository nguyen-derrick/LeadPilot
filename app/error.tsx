"use client";

import { useEffect } from "react";
import { clearPersisted } from "@/lib/persisted";

/**
 * Last line of defence. The store already drops saved state it cannot render,
 * but a white screen reading "a client-side exception has occurred" is the
 * worst possible failure for a demo, so anything that still slips through
 * lands here with a way out instead.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-[560px] flex-col justify-center px-4">
      <div className="card p-7">
        <p className="text-[11px] font-medium uppercase tracking-wider text-ink-faint">
          Something broke
        </p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink">
          This page could not render.
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
          Usually this means saved pipeline data in your browser was written by
          an older version of LeadPilot. Clearing it and running the pipeline
          again fixes it. Nothing is stored on a server, so nothing is lost.
        </p>

        {error.digest && (
          <p className="mt-4 font-mono text-[11px] text-ink-faint">
            digest {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            onClick={() => {
              clearPersisted();
              // A full load, not reset(): the bad value may already be in
              // React state, where re-rendering would just hit it again.
              window.location.href = "/";
            }}
          >
            Clear saved data and restart
          </button>
          <button className="btn" onClick={reset}>
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}
