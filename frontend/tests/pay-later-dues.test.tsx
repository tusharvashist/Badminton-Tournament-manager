import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/player/dashboard',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

import { AuthProvider } from '@/context/AuthContext';
import PlayerDashboardView from '@/components/PlayerDashboardView';

function makePlayerJwt(): string {
  const toB64Url = (obj: Record<string, any>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${toB64Url({ alg: 'HS256', typ: 'JWT' })}.${toB64Url({
    sub: 'p-2',
    role: 'player',
    email: 'paylater@example.com',
    name: 'Tushar',
    exp: Math.floor(Date.now() / 1000) + 7200,
  })}.mocksig`;
}

describe('Player Dashboard Pay Later Dues Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockReset();
    localStorage.setItem('shuttlepro_token', makePlayerJwt());
    localStorage.setItem('shuttlepro_role', 'player');
    localStorage.setItem('shuttlepro_email', 'paylater@example.com');
    localStorage.setItem(
      'shuttlepro_user',
      JSON.stringify({
        id: 'p-2',
        email: 'paylater@example.com',
        full_name: 'Tushar',
        phone: '9876543210',
        dob: '1986-06-15',
        gender: 'MALE',
        state: 'Haryana',
        city: 'Faridabad',
        role: 'player',
      })
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/players/me')) {
          return {
            ok: true,
            status: 200,
            text: async () => '',
            json: async () => ({
              player: {
                id: 'p-2',
                full_name: 'Tushar',
                email: 'paylater@example.com',
                phone: '9876543210',
                dob: '1986-06-15',
                gender: 'MALE',
                state: 'Haryana',
                city: 'Faridabad',
                role: 'player',
              },
              registrations: [
                {
                  entry_id: 'e-pl-1',
                  tournament_id: 't-pl',
                  tournament_slug: 'gurugram-open',
                  tournament_title: 'Gurugram Open 2027',
                  tournament_upi_ids: ['gurugram@okicici'],
                  primary_upi_id: 'gurugram@okicici',
                  category_id: 'c-1',
                  category_code: 'MS35+',
                  category_name: "Men's Singles 35+",
                  event_type: 'SINGLES',
                  entry_fee: 1500,
                  entry_status: 'REGISTERED',
                  verification_status: 'PAYMENT_PENDING',
                  payment_status: 'PAYMENT_PENDING',
                  rejection_comment: null,
                  utr_number: null,
                  expected_amount: 1500,
                },
                {
                  entry_id: 'e-pl-2',
                  tournament_id: 't-pl',
                  tournament_slug: 'gurugram-open',
                  tournament_title: 'Gurugram Open 2027',
                  tournament_upi_ids: ['gurugram@okicici'],
                  primary_upi_id: 'gurugram@okicici',
                  category_id: 'c-2',
                  category_code: 'MD80+',
                  category_name: "Men's Doubles 80+",
                  event_type: 'DOUBLES',
                  entry_fee: 3000,
                  entry_status: 'REGISTERED',
                  verification_status: 'PAYMENT_PENDING',
                  payment_status: 'PAYMENT_PENDING',
                  rejection_comment: null,
                  utr_number: null,
                  expected_amount: 3000,
                },
              ],
              upcoming_matches: [],
            }),
          } as any;
        }
        if (url.includes('/qr-code')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tournament_slug: 'gurugram-open',
              amount: 4500,
              upi_id: 'gurugram@okicici',
              upi_link: 'upi://pay?pa=gurugram@okicici&am=4500&cu=INR',
              qr_code_data_uri: 'data:image/png;base64,iVBORw0KGgo=',
            }),
          } as any;
        }
        if (url.includes('/entries/resubmit-payment')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: 'success',
              entry_id: 'e-pl-1',
              entry_ids: ['e-pl-1', 'e-pl-2'],
              payment_id: 'pay-dues-1',
              payment_status: 'PAYMENT_DONE',
              utr_number: 'DUESUTR123456',
            }),
          } as any;
        }
        return { ok: true, status: 200, json: async () => ({}) } as any;
      })
    );
  });

  it('shows Payment Pending (Pay Later), Pay Dues buttons, UPI QR/deep link, and marks paid on UTR submit', async () => {
    render(
      <AuthProvider>
        <PlayerDashboardView />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Payment Pending \(Pay Later\)/i).length).toBe(2);
      expect(screen.getByText(/Pay All Pending Dues/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Pay Dues \(₹1,500\)/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Pay All Pending Dues/i }));

    await waitFor(() => {
      expect(screen.getByText(/Pay Dues \/ Submit UTR/i)).toBeInTheDocument();
      const upiLink = screen.getByRole('link', { name: /Open UPI App to Pay/i });
      expect(upiLink).toHaveAttribute('href', expect.stringContaining('upi://pay?pa=gurugram@okicici'));
    });

    fireEvent.change(screen.getByPlaceholderText(/e\.g\., 432198765432/i), {
      target: { value: 'DUESUTR123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit UTR for 2 Categories/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Payment Done \(Under Review\)/i).length).toBeGreaterThanOrEqual(2);
    });
  });
});
