import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CourseAssessmentsPage from '../src/app/learn/[courseId]/assessments/page';

vi.mock('next/navigation', () => ({
  useParams: () => ({ courseId: 'c1' }),
  usePathname: () => '/learn/c1/assessments',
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
    if (path.includes('/quizzes') && !path.includes('/attempts')) {
      return {
        items: [
          {
            id: 'q1',
            courseId: 'c1',
            title: 'Checkpoint Quiz',
            description: 'Test knowledge',
            passingScore: 70,
            maxAttempts: 3,
            cooldownMinutes: 0,
            timeLimitMinutes: 15,
            questions: [
              { id: 'qq1', prompt: 'What is idempotency?', options: ['Retry safety', 'Caching'], orderIndex: 1 },
            ],
          },
        ],
      };
    }
    return { items: [] };
  }),
}));

describe('Assessments Page (A08, A09)', () => {
  it('renders quiz questions and attempt counter', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <CourseAssessmentsPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Checkpoint Quiz')).toBeInTheDocument();
      expect(screen.getByText(/What is idempotency\?/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Submit Quiz Attempt/i })).toBeInTheDocument();
    });
  });
});
