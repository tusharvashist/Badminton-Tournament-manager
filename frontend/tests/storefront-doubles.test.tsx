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
  usePathname: () => '/t/faridabad-open',
  useParams: () => ({ slug: 'faridabad-open' }),
  useSearchParams: () => new URLSearchParams(),
}));

import { AuthProvider } from '@/context/AuthContext';
import TournamentStorefrontPage from '@/app/t/[slug]/page';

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

const SAMPLE_TOURNAMENT_RESPONSE = {
  id: 't-100',
  slug: 'faridabad-open',
  title: 'Faridabad Open 2027',
  venue: 'Sector 12 Indoor Stadium',
  city: 'Faridabad',
  start_date: '2027-08-15',
  end_date: '2027-08-17',
  registration_deadline: '2027-08-10T23:59:59Z',
  age_cutoff_date: '2027-12-31',
  upi_ids: ['faridabad@upi'],
  max_non_mixed_events: 3,
  max_mixed_events: 1,
  status: 'OPEN',
  organizer_id: 'org-1',
  categories: [
    {
      id: 'cat-ms35',
      tournament_id: 't-100',
      code: 'MS35+',
      name: "Men's Singles 35+",
      event_type: 'SINGLES',
      gender_rule: 'MALE',
      min_individual_age: 35,
      min_combined_age: null,
      entry_fee: 1500,
      draw_size: 32,
      entry_count: 0,
    },
    {
      id: 'cat-md60',
      tournament_id: 't-100',
      code: 'MD60+',
      name: "Men's Doubles 60+",
      event_type: 'DOUBLES',
      gender_rule: 'MALE',
      min_individual_age: 30,
      min_combined_age: 60,
      entry_fee: 3000,
      draw_size: 16,
      entry_count: 0,
    },
    {
      id: 'cat-md70',
      tournament_id: 't-100',
      code: 'MD70+',
      name: "Men's Doubles 70+",
      event_type: 'DOUBLES',
      gender_rule: 'MALE',
      min_individual_age: 30,
      min_combined_age: 70,
      entry_fee: 3000,
      draw_size: 16,
      entry_count: 0,
    },
  ],
};

describe('Tournament Storefront Prefill & Per-Category Doubles UI', () => {
  let playersMeCalls = 0;

  beforeEach(() => {
    localStorage.clear();
    playersMeCalls = 0;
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
          playersMeCalls += 1;
          return {
            ok: true,
            status: 200,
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
              registrations: [],
              entries: [],
              upcoming_matches: [],
            }),
          } as any;
        }

        if (url.includes('/tournaments/faridabad-open')) {
          return {
            ok: true,
            status: 200,
            json: async () => SAMPLE_TOURNAMENT_RESPONSE,
          } as any;
        }

        return { ok: true, status: 200, json: async () => ({}) } as any;
      })
    );
  });

  it('calls /api/v1/players/me exactly once and renders independent per-category doubles partner cards + placeholder', async () => {
    render(
      <AuthProvider>
        <TournamentStorefrontPage />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('MD60+')).toBeInTheDocument();
      expect(screen.getByText('MD70+')).toBeInTheDocument();
    });

    // Wait for initial player prefill request
    await waitFor(() => {
      expect(playersMeCalls).toBe(1);
    });

    // Toggle multiple categories -> must NOT trigger extra /players/me fetches
    fireEvent.click(screen.getByText('MD60+'));
    fireEvent.click(screen.getByText('MD70+'));
    fireEvent.click(screen.getAllByText('MS35+')[0]);
    fireEvent.click(screen.getAllByText('MS35+')[0]);

    // Both independent doubles partner cards appear
    await waitFor(() => {
      expect(screen.getByText(/Copy partner from MD60\+/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Partner not confirmed \(add partner later\)/i).length).toBe(2);
    });

    // Check "Partner not confirmed" on first doubles card -> shows "Partner of Tushar"
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);

    await waitFor(() => {
      expect(screen.getByText(/Partner of Tushar/i)).toBeInTheDocument();
    });

    expect(playersMeCalls).toBe(1);
  });
});
