'use client';

import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/features/auth/AuthContext';
import { RoleDashboard } from '@/features/dashboard/RoleDashboard';

function DashboardInner() {
  const { user } = useAuth();
  if (!user) return null;
  return <RoleDashboard user={user} />;
}

export default function DashboardPage() {
  return (
    <AppShell>
      <DashboardInner />
    </AppShell>
  );
}
