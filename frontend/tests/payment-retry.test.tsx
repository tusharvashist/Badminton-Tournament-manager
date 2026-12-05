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
    sub: 'p-1',
    role: 'player',
    email: 'tushar@example.com',
    name: 'Tushar',
    exp: Math.floor(Date.now() / 1000) + 7200,
  })}.mocksig`;
}

describe('Player Dashboard Multi-Entry Retry Payment Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockReset();
    const jwt = makePlayerJwt();
    localStorage.setItem('shuttlepro_token', jwt);
    localStorage.setItem('shuttlepro_role', 'player');
    localStorage.setItem('shuttlepro_email', 'tushar@example.com');
    localStorage.setItem(
      'shuttlepro_user',
      JSON.stringify({
        id: 'p-1',
        email: 'tushar@example.com',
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
                id: 'p-1',
                full_name: 'Tushar',
                email: 'tushar@example.com',
                phone: '9876543210',
                dob: '1986-06-15',
                gender: 'MALE',
                state: 'Haryana',
                city: 'Faridabad',
                club_name: 'Faridabad Smashers',
                role: 'player',
              },
              registrations: [
                {
                  entry_id: 'e-1',
                  tournament_id: 't-1',
                  tournament_slug: 'faridabad-open',
                  tournament_title: 'Faridabad Open 2027',
                  category_id: 'c-1',
                  category_code: 'MS35+',
                  category_name: "Men's Singles 35+",
                  event_type: 'SINGLES',
                  entry_fee: 1500,
                  entry_status: 'REGISTERED',
                  verification_status: 'REJECTED',
                  payment_status: 'PAYMENT_PENDING',
                  rejection_comment: 'Partial payment — pending MS35+ fee',
                  utr_number: 'OLDUTR111111',
                  expected_amount: 4500,
                },
                {
                  entry_id: 'e-2',
                  tournament_id: 't-1',
                  tournament_slug: 'faridabad-open',
                  tournament_title: 'Faridabad Open 2027',
                  category_id: 'c-2',
                  category_code: 'MD100+',
                  category_name: "Men's Doubles 100+",
                  event_type: 'DOUBLES',
                  entry_fee: 3000,
                  entry_status: 'REGISTERED',
                  verification_status: 'REJECTED',
                  payment_status: 'PAYMENT_PENDING',
                  rejection_comment: 'Partial payment — pending MD100+ fee',
                  utr_number: 'OLDUTR111111',
                  expected_amount: 4500,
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
              tournament_slug: 'faridabad-open',
              amount: 4500,
              upi_id: 'faridabad@upi',
              upi_link: 'upi://pay?pa=faridabad@upi&am=4500',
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
              entry_id: 'e-1',
              entry_ids: ['e-1', 'e-2'],
              payment_id: 'pay-new',
              payment_status: 'PAYMENT_DONE',
              utr_number: 'NEWUTR999888',
            }),
          } as any;
        }
        return { ok: true, status: 200, json: async () => ({}) } as any;
      })
    );
  });

  it('shows Pay All Pending Categories, opens Retry Payment modal with dynamic total, and updates entries to Payment Done (Under Review)', async () => {
    render(
      <AuthProvider>
        <PlayerDashboardView />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Pay All Pending Categories/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Retry Payment/i).length).toBe(2);
      expect(screen.getByText(/Partial payment — pending MS35\+ fee/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Pay All Pending Categories/i));

    await waitFor(() => {
      expect(screen.getByText(/Retry Payment \/ Submit New UTR/i)).toBeInTheDocument();
      expect(screen.getAllByText('₹4,500').length).toBeGreaterThanOrEqual(2);
    });

    const utrInput = screen.getByPlaceholderText(/e\.g\., 432198765432/i);
    fireEvent.change(utrInput, { target: { value: 'NEWUTR999888' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit UTR for 2 Categories/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Payment Done \(Under Review\)/i).length).toBeGreaterThanOrEqual(2);
    });
  });
});
