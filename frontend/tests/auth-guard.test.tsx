import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replaceMock = vi.fn();
const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
    prefetch: vi.fn(),
  }),
  usePathname: () => '/admin/tournaments/new',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

import { AuthProvider } from '@/context/AuthContext';
import AdminLayout from '@/app/admin/layout';
import CreateTournamentPage from '@/app/admin/tournaments/new/page';

describe('Unauthenticated Organizer Admin Guard', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockReset();
    pushMock.mockReset();
  });

  it('redirects unauthenticated visit to /admin/tournaments/new to /login?role=organizer and never renders organizer@beastmode.org', async () => {
    render(
      <AuthProvider>
        <AdminLayout>
          <CreateTournamentPage />
        </AdminLayout>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalled();
    });

    const redirectArg = replaceMock.mock.calls[0]?.[0] as string;
    expect(redirectArg.startsWith('/login?role=organizer')).toBe(true);
    expect(screen.queryByText(/organizer@beastmode\.org/i)).not.toBeInTheDocument();
  });
});
