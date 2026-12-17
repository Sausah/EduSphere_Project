import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomePage from '../src/app/page';

describe('HomePage', () => {
  it('renders EduSphere heading and auth links', () => {
    render(<HomePage />);
    expect(
      screen.getByRole('heading', { name: /Unified Learning, Assessment/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign In/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Create Account/i })).toHaveAttribute(
      'href',
      '/register',
    );
  });
});
