import Link from 'next/link';
import { ShieldCheck, ArrowRight, Wallet, Lock, Activity } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#101828] text-white">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#101828] sm:text-xl">PayFlow</span>
          </div>
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:px-4 sm:py-2"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 sm:px-4 sm:py-2"
            >
              Get Started
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#2563EB]">
            Simulated FinTech Platform • Educational Portfolio Project
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-tight text-[#101828] sm:text-4xl lg:text-5xl">
            Payments made simple. Security made smarter.
          </h1>
          <p className="mt-4 text-base text-[#64748B] sm:mt-6 sm:text-lg">
            PayFlow is a production-style simulated payment processing and digital wallet platform
            featuring double-entry accounting, idempotent transfers, rule-based fraud detection,
            and merchant checkout workflows.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:mt-10 sm:flex-row sm:gap-4">
            <Link
              href="/register"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#101828] px-6 py-3 text-sm font-semibold text-white hover:bg-[#172554] sm:w-auto"
            >
              Create Account <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
            >
              Demo Login
            </Link>
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:mt-20 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <Wallet className="h-8 w-8 text-[#2563EB]" />
            <h3 className="mt-4 text-lg font-semibold text-[#101828]">Double-Entry Ledger</h3>
            <p className="mt-2 text-sm text-[#64748B]">
              Immutable financial ledger with balanced debit and credit entries, row-level locking,
              and reconciliation.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <Lock className="h-8 w-8 text-[#16A34A]" />
            <h3 className="mt-4 text-lg font-semibold text-[#101828]">Idempotent & Concurrent</h3>
            <p className="mt-2 text-sm text-[#64748B]">
              PostgreSQL-backed idempotency keys and deterministic lock ordering prevent duplicate
              debits and race conditions.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <Activity className="h-8 w-8 text-[#F59E0B]" />
            <h3 className="mt-4 text-lg font-semibold text-[#101828]">Real-Time Fraud Engine</h3>
            <p className="mt-2 text-sm text-[#64748B]">
              Rule-based risk scoring (0–100) with explainable triggered rules and admin review
              workflows.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
