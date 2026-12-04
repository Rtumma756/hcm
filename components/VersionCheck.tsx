"use client";

import { useEffect, useState } from "react";

/**
 * Stale-tab guard. An open phone tab keeps running the JS it loaded — a
 * deploy never refreshes it — so after a fix ships, a user can still be
 * tapping the old build. The build stamps its short commit SHA into
 * public/version.json (prebuild) and into NEXT_PUBLIC_APP_VERSION; this
 * component re-fetches version.json and, when they differ, shows one slim
 * banner offering a refresh. Nothing renders when the build is current.
 */
export default function VersionCheck() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const baked = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
    if (baked === "dev") return; // local dev — no release to compare with
    let stopped = false;
    async function check() {
      try {
        const res = await fetch("/version.json", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { sha?: string };
        if (!stopped && data.sha && data.sha !== baked) {
          setUpdateReady(true);
        }
      } catch {
        // Offline or unreachable — stay quiet, the app still works.
      }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  if (!updateReady) return null;
  return (
    <div
      data-testid="version-banner"
      className="alert alert-warning text-center mb-0 py-2"
      role="status"
    >
      A newer version of HCM is live.{" "}
      <button
        type="button"
        className="btn btn-sm btn-warning ms-1"
        onClick={() => window.location.reload()}
      >
        Refresh
      </button>
    </div>
  );
}
