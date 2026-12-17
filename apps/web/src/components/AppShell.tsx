'use client';

import { UserRole } from '@edusphere/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/features/auth/AuthContext';

interface NavItem {
  href: string;
  label: string;
  roles?: readonly UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/catalog', label: 'Course Catalog' },
  { href: '/certificates', label: 'Certificates' },
  { href: '/author', label: 'Authoring Studio', roles: [UserRole.COURSE_AUTHOR, UserRole.ADMIN] },
  {
    href: '/grading',
    label: 'Grading & Rubrics',
    roles: [UserRole.INSTRUCTOR, UserRole.ASSESSOR, UserRole.ADMIN],
  },
  {
    href: '/approvals',
    label: 'AI Approvals',
    roles: [UserRole.INSTRUCTOR, UserRole.COURSE_AUTHOR, UserRole.ASSESSOR, UserRole.ADMIN],
  },
  { href: '/ai-assistant', label: 'AI Assistant' },
  { href: '/analytics', label: 'Analytics & Reports', roles: [UserRole.INSTRUCTOR, UserRole.ADMIN] },
  { href: '/notifications', label: 'Notifications' },
];

export function AppShell({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: readonly UserRole[];
}) {
  const { user, isLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Restoring your EduSphere session...
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <h1 className="text-xl font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your role ({user.role}) does not have permission to view this workspace.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-lg font-bold text-indigo-600">
              EduSphere
            </Link>
            <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1">
              {visibleNav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              {user.role}
            </span>
            <span className="text-sm text-slate-700">{user.fullName}</span>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
