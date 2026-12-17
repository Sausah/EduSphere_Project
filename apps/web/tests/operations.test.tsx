import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AnalyticsPage from '../src/app/analytics/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/analytics',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'admin-1',
      email: 'admin@edusphere.local',
      fullName: 'Taylor Administrator',
      role: 'ADMIN',
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    isLoading: false,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api-client', () => ({
  getAccessToken: () => 'tok',
  apiFetch: vi.fn(async (path: string) => {
    if (path === '/analytics/overview') {
      return {
        totals: {
          totalEnrollments: 12,
          completedEnrollments: 8,
          totalQuizAttempts: 20,
          totalSubmissions: 6,
          totalCertificates: 7,
        },
        courses: [
          {
            courseId: 'c1',
            courseTitle: 'Enterprise Distributed Systems',
            enrollments: 12,
            completions: 8,
            completionRatePercent: 67,
            avgProgressPercent: 80,
            quizAttempts: 20,
            quizPassRatePercent: 85,
            certificatesIssued: 7,
          },
        ],
      };
    }
    return { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
  }),
}));

describe('Analytics & Admin Reporting Page (A13)', () => {
  it('displays metrics, course breakdown, and Admin CSV export button', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AnalyticsPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Enterprise Distributed Systems')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Export Admin CSV Report/i })).toBeInTheDocument();
    });
  });
});
