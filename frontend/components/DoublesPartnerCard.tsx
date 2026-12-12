'use client';

import React from 'react';
import { Copy, Users, AlertCircle, CheckCircle2, UserPlus } from 'lucide-react';
import { Category, calculateAgeOnCutoff } from '@/lib/api';
import { INDIAN_STATES, getSuggestedCitiesForState } from '@/lib/indianLocations';

export interface DoublesPartnerDraft {
  category: Category;
  partner_confirmed: boolean;
  player2_name: string;
  player2_email: string;
  player2_phone: string;
  player2_password: string;
  player2_dob: string;
  player2_gender: 'MALE' | 'FEMALE';
  player2_state: string;
  player2_city: string;
  player2_club_name: string;
}

interface DoublesPartnerCardProps {
  item: DoublesPartnerDraft;
  primaryPlayerName: string;
  primaryPlayerAge: number;
  ageCutoffDate: string;
  previousCategoryLabel?: string;
  onCopyFromPrevious?: () => void;
  onChange: (field: keyof DoublesPartnerDraft, value: string | boolean) => void;
}

export default function DoublesPartnerCard({
  item,
  primaryPlayerName,
  primaryPlayerAge,
  ageCutoffDate,
  previousCategoryLabel,
  onCopyFromPrevious,
  onChange,
}: DoublesPartnerCardProps) {
  const { category } = item;
  const partnerAge = item.player2_dob ? calculateAgeOnCutoff(item.player2_dob, ageCutoffDate) : 0;
  const combinedAge = primaryPlayerAge + partnerAge;
  const minAge = category.min_individual_age ?? 0;
  const maxAge = category.max_individual_age ?? null;
  const minCombined = category.min_combined_age || 0;
  const isMinOk = minAge <= 0 || (partnerAge >= minAge && primaryPlayerAge >= minAge);
  const isMaxOk = maxAge === null || (partnerAge <= maxAge && primaryPlayerAge <= maxAge);
  const isIndividualValid = isMinOk && isMaxOk;
  const isCombinedValid = minCombined === 0 || combinedAge >= minCombined;
  const isEligible = isIndividualValid && isCombinedValid;

  const suggestedCities = getSuggestedCitiesForState(item.player2_state || 'Haryana');
  const datalistId = `partner-cities-${category.id}`;
  const placeholderText = `Partner of ${primaryPlayerName.trim() || 'Player 1'}`;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-xs font-bold">
              {category.code}
            </span>
            <h3 className="text-sm font-bold text-white">{category.name}</h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Min age: {minAge > 0 ? `${minAge}+` : 'Open'}
            {maxAge !== null ? ` • Max age: ${maxAge}` : ''}
            {minCombined > 0 ? ` • Combined min: ${minCombined}+` : ''}
          </p>
        </div>

        {previousCategoryLabel && onCopyFromPrevious && (
          <button
            type="button"
            onClick={onCopyFromPrevious}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-cyan-500/40 hover:bg-cyan-500/10 text-cyan-300 text-xs font-semibold transition self-start sm:self-auto"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy partner from {previousCategoryLabel}
          </button>
        )}
      </div>

      <label className="min-h-[44px] flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 cursor-pointer transition">
        <input
          type="checkbox"
          checked={!item.partner_confirmed}
          onChange={(e) => onChange('partner_confirmed', !e.target.checked)}
          className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-950 text-amber-400"
        />
        <div className="flex-1">
          <div className="text-xs font-bold text-amber-300">
            Partner not confirmed (add partner later)
          </div>
          <div className="text-[11px] text-slate-400">
            Hold your spot now and add partner details before draws lock.
          </div>
        </div>
      </label>

      {!item.partner_confirmed ? (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Listed as <strong className="text-white">&quot;{placeholderText}&quot;</strong> until confirmed.
          </span>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Partner Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="Saurabh Verma"
                value={item.player2_name}
                onChange={(e) => onChange('player2_name', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Partner Email *
              </label>
              <input
                type="email"
                required
                placeholder="partner@example.com"
                value={item.player2_email}
                onChange={(e) => onChange('player2_email', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Partner Phone *
              </label>
              <input
                type="tel"
                required
                placeholder="9811122334"
                value={item.player2_phone}
                onChange={(e) => onChange('player2_phone', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Partner Password (new player)
              </label>
              <input
                type="password"
                minLength={6}
                placeholder="Min 6 chars (optional if existing)"
                value={item.player2_password}
                onChange={(e) => onChange('player2_password', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Date of Birth *
              </label>
              <input
                type="date"
                required
                value={item.player2_dob}
                onChange={(e) => onChange('player2_dob', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Gender *
              </label>
              <select
                value={item.player2_gender}
                onChange={(e) => onChange('player2_gender', e.target.value as 'MALE' | 'FEMALE')}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                State *
              </label>
              <select
                required
                value={item.player2_state}
                onChange={(e) => onChange('player2_state', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                City *
              </label>
              <input
                type="text"
                required
                list={datalistId}
                placeholder="Gurugram"
                value={item.player2_city}
                onChange={(e) => onChange('player2_city', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
              <datalist id={datalistId}>
                {suggestedCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Club / Academy (Optional)
              </label>
              <input
                type="text"
                placeholder="Surjit Badminton Academy"
                value={item.player2_club_name}
                onChange={(e) => onChange('player2_club_name', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs border ${
              isEligible
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {isEligible ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>
                <Users className="w-3.5 h-3.5 inline mr-1" />
                {primaryPlayerAge}y + {partnerAge}y = <strong>{combinedAge}y</strong>
                {minCombined > 0 && ` (Min ${minCombined}+)`}
              </span>
            </span>
            <span className="font-bold">{isEligible ? 'Eligible' : 'Below Age Requirement'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
