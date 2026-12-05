'use client';

import React, { useState } from 'react';
import { X, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  confirmEntryPartner,
  calculateAgeOnCutoff,
  ConfirmPartnerPayload,
} from '@/lib/api';
import { INDIAN_STATES, getSuggestedCitiesForState } from '@/lib/indianLocations';

export interface ConfirmPartnerTarget {
  entryId: string;
  categoryCode: string;
  categoryName: string;
  player1Name: string;
  player1Age?: number;
  player1Dob?: string | null;
  ageCutoffDate?: string | null;
  minIndividualAge?: number;
  minCombinedAge?: number | null;
  defaultGender?: 'MALE' | 'FEMALE';
}

interface ConfirmPartnerModalProps {
  target: ConfirmPartnerTarget;
  token?: string;
  onClose: () => void;
  onConfirmed: (updatedEntry: any) => void;
}

export default function ConfirmPartnerModal({
  target,
  token,
  onClose,
  onConfirmed,
}: ConfirmPartnerModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('1984-04-10');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>(target.defaultGender || 'MALE');
  const [stateVal, setStateVal] = useState('Haryana');
  const [cityVal, setCityVal] = useState('');
  const [clubName, setClubName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestedCities = getSuggestedCitiesForState(stateVal);

  const p1Age =
    target.player1Age !== undefined
      ? target.player1Age
      : target.player1Dob && target.ageCutoffDate
      ? calculateAgeOnCutoff(target.player1Dob, target.ageCutoffDate)
      : 0;
  const p2Age =
    dob && target.ageCutoffDate ? calculateAgeOnCutoff(dob, target.ageCutoffDate) : 0;
  const combinedAge = p1Age + p2Age;
  const minIndiv = target.minIndividualAge || 0;
  const minComb = target.minCombinedAge || 0;
  const ageCheckKnown = Boolean(target.ageCutoffDate && p1Age > 0 && p2Age > 0);
  const isAgeValid =
    !ageCheckKnown || (p2Age >= minIndiv && (minComb === 0 || combinedAge >= minComb));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !email.trim() || !phone.trim() || !dob || !cityVal.trim()) {
      setError('Please complete all required partner profile fields.');
      return;
    }

    if (ageCheckKnown && !isAgeValid) {
      setError(
        `Partner does not meet age requirement (Individual ${minIndiv}+${
          minComb > 0 ? `, Combined ${minComb}+` : ''
        }).`
      );
      return;
    }

    const payload: ConfirmPartnerPayload = {
      full_name: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password: password.trim() || undefined,
      dob,
      gender,
      state: stateVal,
      city: cityVal.trim(),
      club_name: clubName.trim() || undefined,
    };

    try {
      setSubmitting(true);
      const updated = await confirmEntryPartner(target.entryId, payload, token);
      onConfirmed(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to confirm partner details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-slate-900 border border-emerald-500/30 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Add Confirmed Partner Details</h3>
              <p className="text-[11px] text-slate-400">
                {target.categoryCode} • {target.player1Name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Partner Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Tarun Khanna"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Partner Email *
              </label>
              <input
                type="email"
                required
                placeholder="partner@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Partner Phone *
              </label>
              <input
                type="tel"
                required
                placeholder="9811122334"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Account Password
              </label>
              <input
                type="password"
                minLength={6}
                placeholder="Min 6 chars (if new player)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Date of Birth *
              </label>
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Gender *
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                State *
              </label>
              <select
                required
                value={stateVal}
                onChange={(e) => setStateVal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                City *
              </label>
              <input
                type="text"
                required
                list="confirm-partner-cities"
                placeholder="e.g. Gurugram"
                value={cityVal}
                onChange={(e) => setCityVal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
              <datalist id="confirm-partner-cities">
                {suggestedCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold uppercase tracking-wider text-slate-300 mb-1">
                Club / Academy (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Delhi Smashers"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {ageCheckKnown && (
            <div
              className={`flex items-center justify-between p-2.5 rounded-xl border ${
                isAgeValid
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {isAgeValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400" />
                )}
                Combined Age: {p1Age}y + {p2Age}y = <strong>{combinedAge}y</strong>
                {minComb > 0 ? ` (Min ${minComb}+)` : ''}
              </span>
              <span className="font-bold">{isAgeValid ? '✓ Eligible' : '✗ Below Minimum'}</span>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 font-semibold">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase tracking-wider transition disabled:opacity-50"
            >
              {submitting ? 'Confirming Partner...' : 'Confirm & Link Partner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
