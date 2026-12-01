"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export interface Me {
  username: string;
  label: string;
  role: "owner" | "admin" | "noc";
  noc: string | null;
}

// One request per page load, shared by every component that asks.
let cache: Promise<Me | null> | null = null;

function fetchMe(): Promise<Me | null> {
  cache ??= fetch("/api/auth/me")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d?.signedIn ? (d as Me) : null))
    .catch(() => null);
  return cache;
}

/** Signed-in user, or null while loading / when signed out. */
export function useSession(): Me | null {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (pathname === "/login") {
      cache = null; // a new sign-in may change who we are
      setMe(null);
      return;
    }
    fetchMe().then((m) => {
      if (!cancelled) setMe(m);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return me;
}
