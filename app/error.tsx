"use client";

import { useEffect } from "react";
import { clearPersisted } from "@/lib/persisted";

/**
 * Last safety net. Saved data the app cannot show is already dropped on load,
 * so this page should be rare, but it always offers a way back.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[560px] py-20">
      <div className="s-card">
        <h1 className="lp-h1">This Page Did Not Load</h1>
        <p className="mt-3 text-ink-dim">
          Data saved in this browser by an older version is the usual cause. Clearing it brings the sample leads back.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            className="s-btn s-btn-main"
            onClick={() => {
              clearPersisted();
              // A full load, because the bad value may already be in memory.
              window.location.href = "/";
            }}
          >
            Clear and Start Over
          </button>
          <button type="button" className="s-btn" onClick={reset}>Try Again</button>
        </div>
      </div>
    </div>
  );
}
