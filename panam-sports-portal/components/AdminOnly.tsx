"use client";

import { useSession } from "@/lib/useSession";

// Renders its children only for users who can see every committee
// (owner/admin). The server still enforces access; this just hides links a
// committee user could not follow.
export default function AdminOnly({ children }: { children: React.ReactNode }) {
  const me = useSession();
  return me && me.role !== "noc" ? <>{children}</> : null;
}
