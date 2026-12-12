'use client';

import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { CreateCategoryPayload } from '@/lib/api';

export type CategoryGroupKey = 'MS' | 'MD' | 'XD' | 'CUSTOM';

export interface EditableCategoryItem extends CreateCategoryPayload {
  idKey: string;
  group: CategoryGroupKey;
  selected: boolean;
  isCustom?: boolean;
}

export function buildDefaultKnockoutCategories(): EditableCategoryItem[] {
  const singles: EditableCategoryItem[] = [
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
    ...[30, 35, 40, 45, 50, 55].map((age) => ({
      idKey: `MS${age}+`,
      group: 'MS' as CategoryGroupKey,
      selected: true,
      code: `MS${age}+`,
      name: `Men Singles ${age}+`,
      event_type: 'SINGLES' as const,
      gender_rule: 'MALE' as const,
      min_individual_age: age,
      max_individual_age: null,
      min_combined_age: null,
      entry_fee: 1500,
      draw_size: 32,
      min_entries_required: 4,
    })),
  ];

  const doubles: EditableCategoryItem[] = [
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
    ...[60, 70, 80, 90, 100, 110].map((comb) => ({
      idKey: `MD${comb}+`,
      group: 'MD' as CategoryGroupKey,
      selected: true,
      code: `MD${comb}+`,
      name: `Men Doubles ${comb}+`,
      event_type: 'DOUBLES' as const,
      gender_rule: 'MALE' as const,
      min_individual_age: comb >= 80 ? 35 : 30,
      max_individual_age: null,
      min_combined_age: comb,
      entry_fee: 3000,
      draw_size: 32,
      min_entries_required: 4,
    })),
  ];

  const mixed: EditableCategoryItem[] = [
    {
      idKey: 'XD_OPEN',
      group: 'XD',
      selected: true,
      code: 'XD_OPEN',
      name: 'Mixed Doubles Open',
      event_type: 'MIXED_DOUBLES',
      gender_rule: 'MIXED',
      min_individual_age: 0,
      max_individual_age: null,
      min_combined_age: null,
      entry_fee: 3000,
      draw_size: 16,
      min_entries_required: 4,
    },
    ...[60, 70, 80, 90, 100].map((comb) => ({
      idKey: `XD${comb}+`,
      group: 'XD' as CategoryGroupKey,
      selected: true,
      code: `XD${comb}+`,
      name: `Mixed Doubles ${comb}+`,
      event_type: 'MIXED_DOUBLES' as const,
      gender_rule: 'MIXED' as const,
      min_individual_age: comb >= 80 ? 35 : 30,
      max_individual_age: null,
      min_combined_age: comb,
      entry_fee: 3000,
      draw_size: 16,
      min_entries_required: 4,
    })),
  ];

  return [...singles, ...doubles, ...mixed];
}

interface TournamentCategoriesStepProps {
  format: 'KNOCKOUT' | 'LEAGUE';
  categories: EditableCategoryItem[];
  onChange: (next: EditableCategoryItem[]) => void;
}

const GROUP_SECTIONS: Array<{ key: CategoryGroupKey; title: string; subtitle: string }> = [
  { key: 'MS', title: "Men's Singles", subtitle: 'Open & 30+ to 55+ age categories' },
  { key: 'MD', title: "Men's Doubles", subtitle: 'Open & 60+ to 110+ combined age categories' },
  { key: 'XD', title: 'Mixed Doubles', subtitle: 'Open & 60+ to 100+ combined age categories' },
  { key: 'CUSTOM', title: 'Custom Categories', subtitle: 'Organizer-added custom events' },
];

export default function TournamentCategoriesStep({
  format,
  categories,
  onChange,
}: TournamentCategoriesStepProps) {
  const [openGroups, setOpenGroups] = useState<Record<CategoryGroupKey, boolean>>({
    MS: true,
    MD: true,
    XD: true,
    CUSTOM: true,
  });

  // Bulk Apply Bar
  const [bulkSinglesFee, setBulkSinglesFee] = useState<string>('1500');
  const [bulkDoublesFee, setBulkDoublesFee] = useState<string>('3000');
  const [bulkMinEntries, setBulkMinEntries] = useState<string>('');
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  // Add Custom Category Form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const [customName, setCustomName] = useState('');
  const [customEventType, setCustomEventType] = useState<'SINGLES' | 'DOUBLES' | 'MIXED_DOUBLES'>('SINGLES');
  const [customGender, setCustomGender] = useState<'MALE' | 'FEMALE' | 'MIXED'>('FEMALE');
  const [customFee, setCustomFee] = useState('1500');
  const [customMinAge, setCustomMinAge] = useState('0');
  const [customMaxAge, setCustomMaxAge] = useState('');
  const [customMinCombined, setCustomMinCombined] = useState('');
  const [customMinEntries, setCustomMinEntries] = useState('4');
  const [customError, setCustomError] = useState<string | null>(null);

  const selectedCount = categories.filter((c) => c.selected).length;

  const updateItem = (idKey: string, patch: Partial<EditableCategoryItem>) => {
    onChange(categories.map((c) => (c.idKey === idKey ? { ...c, ...patch } : c)));
  };

  const toggleGroupAll = (groupKey: CategoryGroupKey, nextSelected: boolean) => {
    onChange(
      categories.map((c) => (c.group === groupKey ? { ...c, selected: nextSelected } : c))
    );
  };

  const handleBulkApply = () => {
    const parsedSinglesFee = Number(bulkSinglesFee);
    const parsedDoublesFee = Number(bulkDoublesFee);
    const parsedMin = Number(bulkMinEntries);

    const applySinglesFee =
      bulkSinglesFee.trim() !== '' && !Number.isNaN(parsedSinglesFee) && parsedSinglesFee >= 0;
    const applyDoublesFee =
      bulkDoublesFee.trim() !== '' && !Number.isNaN(parsedDoublesFee) && parsedDoublesFee >= 0;
    const applyMin =
      bulkMinEntries.trim() !== '' && !Number.isNaN(parsedMin) && parsedMin >= 1;

    if (!applySinglesFee && !applyDoublesFee && !applyMin) {
      setBulkNotice('Enter Singles Fee, Doubles Fee, or Min Entries to apply.');
      setTimeout(() => setBulkNotice(null), 3000);
      return;
    }

    let singlesUpdated = 0;
    let doublesUpdated = 0;
    let minUpdated = 0;

    onChange(
      categories.map((c) => {
        if (!c.selected) return c;
        const isSingles = c.event_type === 'SINGLES';
        const isDoublesOrMixed =
          c.event_type === 'DOUBLES' || c.event_type === 'MIXED_DOUBLES';

        let nextFee = c.entry_fee;
        if (isSingles && applySinglesFee) {
          nextFee = parsedSinglesFee;
          singlesUpdated += 1;
        } else if (isDoublesOrMixed && applyDoublesFee) {
          nextFee = parsedDoublesFee;
          doublesUpdated += 1;
        }

        let nextMin = c.min_entries_required;
        if (applyMin) {
          nextMin = Math.floor(parsedMin);
          minUpdated += 1;
        }

        return {
          ...c,
          entry_fee: nextFee,
          min_entries_required: nextMin,
        };
      })
    );

    const totalUpdated = Math.max(singlesUpdated + doublesUpdated, minUpdated);
    setBulkNotice(
      totalUpdated > 0
        ? `Applied to ${totalUpdated} selected ${totalUpdated === 1 ? 'category' : 'categories'}.`
        : 'No selected categories to update.'
    );
    setTimeout(() => setBulkNotice(null), 3000);
  };

  const handleAddCustomCategory = () => {
    setCustomError(null);
    const code = customCode.trim().toUpperCase().replace(/\s+/g, '_');
    const name = customName.trim();
    if (!code || !name) {
      setCustomError('Enter both a category code and name.');
      return;
    }
    if (categories.some((c) => c.code.toUpperCase() === code)) {
      setCustomError(`Category code "${code}" already exists.`);
      return;
    }

    const minAge = customMinAge.trim() === '' ? 0 : Math.max(0, Number(customMinAge));
    const maxAge = customMaxAge.trim() === '' ? null : Math.max(0, Number(customMaxAge));
    if (maxAge !== null && maxAge < minAge) {
      setCustomError('Max Player Age cannot be lower than Min Player Age.');
      return;
    }

    const minComb =
      customEventType !== 'SINGLES' && customMinCombined.trim() !== ''
        ? Math.max(0, Number(customMinCombined))
        : null;
    const fee = Math.max(0, Number(customFee) || 0);
    const minEntries = Math.max(1, Number(customMinEntries) || 4);

    const newItem: EditableCategoryItem = {
      idKey: `CUSTOM_${code}_${Date.now()}`,
      group: 'CUSTOM',
      selected: true,
      isCustom: true,
      code,
      name,
      event_type: customEventType,
      gender_rule: customEventType === 'MIXED_DOUBLES' ? 'MIXED' : customGender,
      min_individual_age: minAge,
      max_individual_age: maxAge,
      min_combined_age: minComb,
      entry_fee: fee,
      draw_size: 32,
      min_entries_required: minEntries,
    };

    onChange([...categories, newItem]);
    setOpenGroups((prev) => ({ ...prev, CUSTOM: true }));
    setCustomCode('');
    setCustomName('');
    setCustomMaxAge('');
    setCustomMinCombined('');
    setShowCustomForm(false);
  };

  const parseNullableNumber = (raw: string): number | null => {
    if (raw.trim() === '') return null;
    const num = Number(raw);
    return Number.isNaN(num) || num < 0 ? 0 : Math.floor(num);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">
            2. Categories &amp; Host Rules ({selectedCount} Selected)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {format === 'KNOCKOUT'
              ? 'Standard Knockout categories are pre-selected. Uncheck or customize any rule below.'
              : 'League format selected. Toggle or customize the divisions you want to host.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Custom Category
        </button>
      </div>

      {/* Bulk Apply Fee & Min Entries Bar */}
      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
          Bulk Apply Fee &amp; Min Entries
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
          <div>
            <label
              htmlFor="bulk-singles-fee"
              className="block text-[11px] font-semibold text-slate-400 mb-1"
            >
              Singles Fee (₹)
            </label>
            <input
              id="bulk-singles-fee"
              type="number"
              min={0}
              value={bulkSinglesFee}
              onChange={(e) => setBulkSinglesFee(e.target.value)}
              placeholder="1500"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label
              htmlFor="bulk-doubles-fee"
              className="block text-[11px] font-semibold text-slate-400 mb-1"
            >
              Doubles Fee (₹)
            </label>
            <input
              id="bulk-doubles-fee"
              type="number"
              min={0}
              value={bulkDoublesFee}
              onChange={(e) => setBulkDoublesFee(e.target.value)}
              placeholder="3000"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label
              htmlFor="bulk-min-entries"
              className="block text-[11px] font-semibold text-slate-400 mb-1"
            >
              Min Entries to Host (Optional)
            </label>
            <input
              id="bulk-min-entries"
              type="number"
              min={1}
              max={64}
              value={bulkMinEntries}
              onChange={(e) => setBulkMinEntries(e.target.value)}
              placeholder="e.g., 4"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={handleBulkApply}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
          >
            Apply to Selected
          </button>
        </div>

        {bulkNotice && <p className="text-xs text-emerald-400 font-medium">{bulkNotice}</p>}
      </div>

      {/* Add Custom Category Form */}
      {showCustomForm && (
        <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wide">
              New Custom Category
            </h3>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          {customError && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {customError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Code *</label>
              <input
                type="text"
                placeholder="WS_OPEN"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white uppercase font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Name *</label>
              <input
                type="text"
                placeholder="Women's Singles Open"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Event Type</label>
              <select
                value={customEventType}
                onChange={(e) => {
                  const val = e.target.value as 'SINGLES' | 'DOUBLES' | 'MIXED_DOUBLES';
                  setCustomEventType(val);
                  if (val === 'MIXED_DOUBLES') setCustomGender('MIXED');
                  else if (customGender === 'MIXED') setCustomGender('MALE');
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              >
                <option value="SINGLES">Singles</option>
                <option value="DOUBLES">Doubles</option>
                <option value="MIXED_DOUBLES">Mixed Doubles</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Gender Rule</label>
              <select
                value={customEventType === 'MIXED_DOUBLES' ? 'MIXED' : customGender}
                disabled={customEventType === 'MIXED_DOUBLES'}
                onChange={(e) => setCustomGender(e.target.value as 'MALE' | 'FEMALE' | 'MIXED')}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white disabled:opacity-60"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="MIXED">Mixed</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Entry Fee (₹)</label>
              <input
                type="number"
                min={0}
                value={customFee}
                onChange={(e) => setCustomFee(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Min Entries to Host
              </label>
              <input
                type="number"
                min={1}
                value={customMinEntries}
                onChange={(e) => setCustomMinEntries(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Min Player Age (0 = Open)
              </label>
              <input
                type="number"
                min={0}
                value={customMinAge}
                onChange={(e) => setCustomMinAge(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Max Player Age (Optional)
              </label>
              <input
                type="number"
                min={0}
                placeholder="No limit"
                value={customMaxAge}
                onChange={(e) => setCustomMaxAge(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            {customEventType !== 'SINGLES' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Min Combined Age (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g., 70"
                  value={customMinCombined}
                  onChange={(e) => setCustomMinCombined(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAddCustomCategory}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
            >
              Add Category
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Category Groups */}
      <div className="space-y-3">
        {GROUP_SECTIONS.map((section) => {
          const items = categories.filter((c) => c.group === section.key);
          if (items.length === 0) return null;

          const groupSelected = items.filter((c) => c.selected).length;
          const isOpen = openGroups[section.key];

          return (
            <div
              key={section.key}
              className="rounded-2xl bg-slate-950/70 border border-slate-800 overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-slate-900/70 border-b border-slate-800/80">
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((prev) => ({ ...prev, [section.key]: !prev[section.key] }))
                  }
                  className="min-h-[44px] flex items-center gap-2 text-left flex-1 min-w-0"
                >
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>{section.title}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {groupSelected}/{items.length} active
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{section.subtitle}</div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleGroupAll(section.key, true)}
                    className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-[11px] font-semibold text-emerald-300 border border-slate-800"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGroupAll(section.key, false)}
                    className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-[11px] font-semibold text-slate-400 border border-slate-800"
                  >
                    None
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="p-3 space-y-2.5">
                  {items.map((cat) => {
                    const isDoubles = cat.event_type !== 'SINGLES';
                    return (
                      <div
                        key={cat.idKey}
                        className={`p-3 rounded-xl border transition space-y-3 ${
                          cat.selected
                            ? 'bg-slate-900/90 border-emerald-500/35'
                            : 'bg-slate-950/40 border-slate-800/70 opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => updateItem(cat.idKey, { selected: !cat.selected })}
                            className="min-h-[44px] flex items-center gap-2.5 text-left flex-1 min-w-0"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                cat.selected
                                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                  : 'bg-slate-950 border-slate-600'
                              }`}
                            >
                              {cat.selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-mono font-bold text-emerald-300">
                                  {cat.code}
                                </span>
                                <span className="text-sm font-bold text-white truncate">
                                  {cat.name}
                                </span>
                              </div>
                            </div>
                          </button>

                          {cat.isCustom && (
                            <button
                              type="button"
                              aria-label={`Delete ${cat.code}`}
                              onClick={() =>
                                onChange(categories.filter((c) => c.idKey !== cat.idKey))
                              }
                              className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-slate-400 hover:text-rose-400 inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {cat.selected && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 border-t border-slate-800/70">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Entry Fee (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={cat.entry_fee}
                                onChange={(e) =>
                                  updateItem(cat.idKey, {
                                    entry_fee: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Min Player Age
                              </label>
                              <input
                                type="number"
                                min={0}
                                placeholder="0 (Open)"
                                value={cat.min_individual_age ?? 0}
                                onChange={(e) =>
                                  updateItem(cat.idKey, {
                                    min_individual_age: parseNullableNumber(e.target.value) ?? 0,
                                  })
                                }
                                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Max Player Age
                              </label>
                              <input
                                type="number"
                                min={0}
                                placeholder="No limit"
                                value={cat.max_individual_age ?? ''}
                                onChange={(e) =>
                                  updateItem(cat.idKey, {
                                    max_individual_age: parseNullableNumber(e.target.value),
                                  })
                                }
                                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            {isDoubles && (
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                  Min Combined Age
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  placeholder="None"
                                  value={cat.min_combined_age ?? ''}
                                  onChange={(e) =>
                                    updateItem(cat.idKey, {
                                      min_combined_age: parseNullableNumber(e.target.value),
                                    })
                                  }
                                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            )}

                            <div className={isDoubles ? 'col-span-2 sm:col-span-4' : ''}>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Min Entries Required to Host
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={64}
                                value={cat.min_entries_required}
                                onChange={(e) =>
                                  updateItem(cat.idKey, {
                                    min_entries_required: Math.max(1, Number(e.target.value) || 4),
                                  })
                                }
                                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
