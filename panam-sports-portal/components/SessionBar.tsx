"use client";

import { useSession } from "@/lib/useSession";

// Shows who is signed in and a Sign out button. Fetched on the client so the
// pages themselves can stay statically generated.
export default function SessionBar() {
  const me = useSession();
  if (!me) return null;

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/login");
  }

  return (
    <div className="fixed right-3 top-3 z-40 flex items-center gap-3 rounded-full border border-paper-line bg-paper/95 py-1.5 pl-4 pr-2 text-xs text-navy-soft shadow-card backdrop-blur print:hidden">
      <span>
        {me.label}
        {me.role !== "noc" && <span className="text-navy-faint"> · all committees</span>}
      </span>
      <button
        type="button"
        onClick={signOut}
        className="rounded-full bg-navy px-3 py-1 font-medium text-paper transition-colors hover:bg-blue-dim"
      >
        Sign out
      </button>
    </div>
  );
}
