import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PrintableDrawSheet from '@/components/PrintableDrawSheet';
import type { DrawBracketResponse, Tournament } from '@/lib/api';

describe('PrintableDrawSheet Component', () => {
  it('renders visible bracket match cards with player names, seed badges, and BYE labels', () => {
    const tournament: Tournament = {
      id: 't-1',
      title: 'Faridabad Veterans Open 2027',
      slug: 'faridabad-open-2027',
      venue: 'Nahar Singh Indoor Complex',
      city: 'Faridabad',
      start_date: '2027-08-15',
      end_date: '2027-08-17',
      registration_deadline: '2027-08-10T23:59:59Z',
      age_cutoff_date: '2027-12-31',
      upi_ids: ['sample@upi'],
      max_non_mixed_events: 3,
      max_mixed_events: 1,
      status: 'OPEN',
      organizer_id: 'org-1',
      categories: [],
    };

    const bracket: DrawBracketResponse = {
      category_id: 'cat-1',
      category_code: 'MS35+',
      category_name: "Men's Singles 35+",
      bracket_size: 4,
      total_entries: 3,
      rounds: [
        {
          round_number: 1,
          round_name: 'Semi-Finals',
          matches: [
            {
              id: 'm-1',
              category_id: 'cat-1',
              round_number: 1,
              match_number: 1,
              is_bye: true,
              status: 'COMPLETED',
              slot_a_entry_id: 'e-1',
              slot_b_entry_id: null,
              winner_entry_id: 'e-1',
              slot_a_entry: {
                id: 'e-1',
                player1_name: 'Tushar Sharma',
                player1_city: 'Faridabad',
                seed_rank: 1,
              },
              slot_b_entry: null,
            },
            {
              id: 'm-2',
              category_id: 'cat-1',
              round_number: 1,
              match_number: 2,
              is_bye: false,
              court_number: 'Court 2',
              status: 'SCHEDULED',
              slot_a_entry_id: 'e-2',
              slot_b_entry_id: 'e-3',
              slot_a_entry: {
                id: 'e-2',
                player1_name: 'Saurabh Verma',
                player1_city: 'Gurgaon',
                seed_rank: 2,
              },
              slot_b_entry: {
                id: 'e-3',
                player1_name: 'Tarun Kapoor',
                player1_city: 'Delhi',
                seed_rank: null,
              },
            },
          ],
        },
        {
          round_number: 2,
          round_name: 'Final',
          matches: [
            {
              id: 'm-3',
              category_id: 'cat-1',
              round_number: 2,
              match_number: 1,
              is_bye: false,
              status: 'SCHEDULED',
              slot_a_entry_id: 'e-1',
              slot_b_entry_id: null,
              slot_a_entry: {
                id: 'e-1',
                player1_name: 'Tushar Sharma',
                player1_city: 'Faridabad',
                seed_rank: 1,
              },
              slot_b_entry: null,
            },
          ],
        },
      ],
    };

    render(
      <PrintableDrawSheet
        tournament={tournament}
        categoryTitle="Men's Singles 35+"
        categoryCode="MS35+"
        bracket={bracket}
      />
    );

    expect(screen.getByLabelText('Official Printable Tournament Draw Sheet')).toBeInTheDocument();
    expect(screen.getByText(/Faridabad Veterans Open 2027/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Tushar Sharma/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Saurabh Verma/)).toBeInTheDocument();
    expect(screen.getByText(/Tarun Kapoor/)).toBeInTheDocument();
    expect(screen.getAllByText('[1]').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('[2]')).toBeInTheDocument();
    expect(screen.getAllByText('BYE').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/BYE — Auto-Advance/)).toBeInTheDocument();
  });
});
