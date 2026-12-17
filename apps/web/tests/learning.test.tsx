import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LessonType } from '@edusphere/shared';
import CatalogPage from '../src/app/catalog/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/catalog',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      email: 'learner@edusphere.local',
      fullName: 'Avery Learner',
      role: 'LEARNER',
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    isLoading: false,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api-client', () => ({
  ApiClientError: class ApiClientError extends Error {},
  apiFetch: vi.fn(async (path: string) => {
    if (path.startsWith('/courses')) {
      return {
        items: [
          {
            id: 'c1',
            slug: 'dist-sys',
            title: 'Enterprise Distributed Systems',
            description: 'Master consensus and idempotency.',
            category: 'Architecture',
            level: 'Intermediate',
            status: 'PUBLISHED',
            authorId: 'a1',
            instructorId: null,
            publishedAt: null,
            createdAt: new Date().toISOString(),
            topicCount: 2,
            lessonCount: 3,
          },
        ],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
    }
    if (path === '/enrollments/my') {
      return { items: [] };
    }
    return { lessonType: LessonType.DOCUMENT };
  }),
}));

describe('Catalog Page (A05)', () => {
  it('displays published courses and Enroll Now action', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <CatalogPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Enterprise Distributed Systems')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Enroll Now/i })).toBeInTheDocument();
    });
  });
});
