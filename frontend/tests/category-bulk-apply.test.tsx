import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TournamentCategoriesStep, {
  EditableCategoryItem,
} from '@/components/TournamentCategoriesStep';

function Harness({ initial }: { initial: EditableCategoryItem[] }) {
  const [cats, setCats] = useState<EditableCategoryItem[]>(initial);
  return (
    <div>
      <TournamentCategoriesStep format="KNOCKOUT" categories={cats} onChange={setCats} />
      <pre data-testid="state-json">{JSON.stringify(cats)}</pre>
    </div>
  );
}

describe('TournamentCategoriesStep Bulk Apply Bar', () => {
  const makeInitial = (): EditableCategoryItem[] => [
    {
      idKey: 'MS_OPEN',
      group: 'MS',
      selected: true,
      code: 'MS_OPEN',
      name: 'Men Open',
      event_type: 'SINGLES',
      gender_rule: 'MALE',
      min_individual_age: 0,
      max_individual_age: null,
      min_combined_age: null,
      entry_fee: 1500,
      draw_size: 32,
      min_entries_required: 4,
    },
    {
      idKey: 'MS30+',
      group: 'MS',
      selected: false,
      code: 'MS30+',
      name: 'Men Singles 30+',
      event_type: 'SINGLES',
      gender_rule: 'MALE',
      min_individual_age: 30,
      max_individual_age: null,
      min_combined_age: null,
      entry_fee: 1500,
      draw_size: 32,
      min_entries_required: 4,
    },
    {
      idKey: 'MD_OPEN',
      group: 'MD',
      selected: true,
      code: 'MD_OPEN',
      name: 'Men Doubles Open',
      event_type: 'DOUBLES',
      gender_rule: 'MALE',
      min_individual_age: 0,
      max_individual_age: null,
      min_combined_age: null,
      entry_fee: 3000,
      draw_size: 32,
      min_entries_required: 4,
    },
    {
      idKey: 'XD60+',
      group: 'XD',
      selected: true,
      code: 'XD60+',
      name: 'Mixed Doubles 60+',
      event_type: 'MIXED_DOUBLES',
      gender_rule: 'MIXED',
      min_individual_age: 30,
      max_individual_age: null,
      min_combined_age: 60,
      entry_fee: 3000,
      draw_size: 16,
      min_entries_required: 5,
    },
  ];

  it('applies separate Singles/Doubles fees and optional Min Entries only to selected categories', () => {
    render(<Harness initial={makeInitial()} />);

    const singlesInput = screen.getByLabelText('Singles Fee (₹)');
    const doublesInput = screen.getByLabelText('Doubles Fee (₹)');
    const minEntriesInput = screen.getByLabelText('Min Entries to Host (Optional)');
    const applyBtn = screen.getByRole('button', { name: 'Apply to Selected' });

    // 1. Update Singles Fee & Doubles Fee with Min Entries left blank -> preserves existing min_entries_required
    fireEvent.change(singlesInput, { target: { value: '1800' } });
    fireEvent.change(doublesInput, { target: { value: '3600' } });
    fireEvent.click(applyBtn);

    let state: EditableCategoryItem[] = JSON.parse(
      screen.getByTestId('state-json').textContent || '[]'
    );
    expect(state.find((c) => c.code === 'MS_OPEN')).toMatchObject({
      entry_fee: 1800,
      min_entries_required: 4,
    });
    expect(state.find((c) => c.code === 'MS30+')).toMatchObject({
      entry_fee: 1500,
      min_entries_required: 4,
    });
    expect(state.find((c) => c.code === 'MD_OPEN')).toMatchObject({
      entry_fee: 3600,
      min_entries_required: 4,
    });
    expect(state.find((c) => c.code === 'XD60+')).toMatchObject({
      entry_fee: 3600,
      min_entries_required: 5,
    });

    // 2. Enter optional Min Entries = 6 -> applies to all selected categories, leaves unselected unchanged
    fireEvent.change(minEntriesInput, { target: { value: '6' } });
    fireEvent.click(applyBtn);

    state = JSON.parse(screen.getByTestId('state-json').textContent || '[]');
    expect(state.find((c) => c.code === 'MS_OPEN')?.min_entries_required).toBe(6);
    expect(state.find((c) => c.code === 'MD_OPEN')?.min_entries_required).toBe(6);
    expect(state.find((c) => c.code === 'XD60+')?.min_entries_required).toBe(6);
    expect(state.find((c) => c.code === 'MS30+')?.min_entries_required).toBe(4);
  });
});
