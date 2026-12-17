import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AiAssistantPage from '../src/app/ai-assistant/page';
import ApprovalsPage from '../src/app/approvals/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/ai-assistant',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'inst-1',
      email: 'instructor@edusphere.local',
      fullName: 'Jordan Instructor',
      role: 'INSTRUCTOR',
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
    if (path === '/ai/rag/search') {
      return {
        items: [
          {
            chunk_id: 'c1',
            course_id: 'course-1',
            topic_id: 't1',
            lesson_id: 'l1',
            lesson_title: 'Designing Idempotent HTTP APIs',
            content: 'Idempotency prevents duplicate side effects.',
            score: 0.92,
          },
        ],
      };
    }
    if (path === '/approvals') {
      return {
        items: [
          {
            id: 'app-1',
            threadId: 'thr-1',
            requestedById: 'u1',
            requiredRole: 'INSTRUCTOR',
            actionType: 'GRADE_FEEDBACK_DRAFT',
            summary: 'AI Draft Grade 90/100',
            payload: {},
            status: 'PENDING',
            reviewedById: null,
            reviewNote: null,
            reviewedAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    }
    return {};
  }),
}));

describe('AI Assistant & HITL Approvals UI (A14, A15)', () => {
  it('runs RAG semantic search and displays ranked lesson results', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AiAssistantPage />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Semantic course search/i), {
      target: { value: 'idempotency' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByText('Designing Idempotent HTTP APIs')).toBeInTheDocument();
    });
  });

  it('renders pending HITL approvals with Approve & Resume button', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ApprovalsPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('AI Draft Grade 90/100')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Approve & Resume/i })).toBeInTheDocument();
    });
  });
});
