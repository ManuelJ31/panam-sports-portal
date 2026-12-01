import Image from "next/image";
import type { Metadata } from "next";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = {
  title: "Sign in · Panam Sports Executive Monitoring Platform",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <div className="flex items-center gap-2.5">
        <Image
          src="/brand/panam-sports-mark.png"
          alt="Panam Sports"
          width={608}
          height={608}
          className="h-7 w-7"
          priority
        />
        <p className="eyebrow">Panam Sports &middot; Methodologist Program</p>
      </div>
      <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-navy sm:text-4xl">
        Executive Monitoring Platform
      </h1>
      <p className="mt-3 text-sm text-navy-soft">
        Sign in with the credentials assigned to your committee or organization.
      </p>
      <div className="mt-8 rounded-2xl border border-paper-line bg-paper p-6 shadow-card">
        <LoginForm />
      </div>
    </main>
  );
}
