import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-white">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <span className="inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
          EduSphere Enterprise LMS
        </span>
        <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
          Unified Learning, Assessment &amp; Agentic Intelligence
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-300">
          Role-based learning workflows for Learners, Instructors, Course Authors, Assessors, and
          Administrators — backed by PostgreSQL pgvector, Redis/BullMQ, and LangGraph HITL agents.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/login"
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-slate-600 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-800"
          >
            Create Account
          </Link>
        </div>
      </div>
    </main>
  );
}
