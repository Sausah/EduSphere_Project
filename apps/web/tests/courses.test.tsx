import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LessonType, UserRole, type AuthUserDTO } from '@edusphere/shared';
import { LessonPlayer } from '../src/components/player/LessonPlayer';
import { RoleDashboard } from '../src/features/dashboard/RoleDashboard';

vi.mock('@/lib/api-client', () => ({
  apiFetch: vi.fn().mockResolvedValue({
    items: [],
    meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
  }),
}));

describe('Role Dashboards & Lesson Player (A02, A03, A04)', () => {
  it('renders document and video lesson player and invokes completion callback', () => {
    const onComplete = vi.fn();
    render(
      <LessonPlayer
        lesson={{
          id: 'l-1',
          topicId: 't-1',
          title: 'Mixed Video & Doc Lesson',
          type: LessonType.MIXED,
          contentMarkdown: 'Detailed lesson guide content.',
          videoUrl: 'https://example.com/lesson.mp4',
          durationSeconds: 360,
          orderIndex: 1,
          isPublished: true,
        }}
        onMarkComplete={onComplete}
      />,
    );

    expect(screen.getByText('Mixed Video & Doc Lesson')).toBeInTheDocument();
    expect(screen.getByText('Detailed lesson guide content.')).toBeInTheDocument();
    expect(screen.getByLabelText('Video for Mixed Video & Doc Lesson')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark Lesson Complete/i }));
    expect(onComplete).toHaveBeenCalledWith('l-1');
  });

  it('renders role-specific workspaces for all 5 user roles', () => {
    const roles: UserRole[] = [
      UserRole.LEARNER,
      UserRole.INSTRUCTOR,
      UserRole.COURSE_AUTHOR,
      UserRole.ASSESSOR,
      UserRole.ADMIN,
    ];

    for (const role of roles) {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const user: AuthUserDTO = {
        id: `u-${role}`,
        email: `${role.toLowerCase()}@edusphere.local`,
        fullName: `Demo ${role}`,
        role,
        isActive: true,
        createdAt: new Date().toISOString(),
      };

      const { unmount } = render(
        <QueryClientProvider client={qc}>
          <RoleDashboard user={user} />
        </QueryClientProvider>,
      );

      expect(screen.getByRole('heading', { name: new RegExp(role.replace('_', ' '), 'i') })).toBeInTheDocument();
      unmount();
    }
  });
});
