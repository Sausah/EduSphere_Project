import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from '../src/app/login/page';
import RegisterPage from '../src/app/register/page';

const pushMock = vi.fn();
const loginMock = vi.fn();
const registerMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isLoading: false,
    login: loginMock,
    register: registerMock,
    logout: vi.fn(),
    refreshSession: vi.fn(),
  }),
}));

describe('Auth Pages (A01)', () => {
  it('validates login fields and supports demo account quick-fill submission', async () => {
    loginMock.mockResolvedValueOnce({ id: '1', email: 'learner@edusphere.local', role: 'LEARNER' });
    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => {
      expect(screen.getByText(/Valid email address is required/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Learner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'learner@edusphere.local',
        password: 'Learner@123!',
      });
      expect(pushMock).toHaveBeenCalledWith('/dashboard');
    });
  });

  it('validates password policy on registration form', async () => {
    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'test@edusphere.local' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'weak' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText(/Password must be at least 8 characters/i)).toBeInTheDocument();
    });
    expect(registerMock).not.toHaveBeenCalled();
  });
});
