'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  MapPin,
  Calendar,
  Phone,
  Mail,
  Tag,
  Trophy,
  CheckCircle2,
  Clock,
  XCircle,
  Edit3,
  Save,
  Swords,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import ConfirmPartnerModal, { ConfirmPartnerTarget } from '@/components/ConfirmPartnerModal';
import ResubmitPaymentModal, { RetryPaymentModalContext } from '@/components/ResubmitPaymentModal';
import {
  fetchPlayerMe,
  updatePlayerMe,
  PlayerMeDashboardResponse,
  PlayerRegistrationItem,
} from '@/lib/api';
import { INDIAN_STATES, getSuggestedCitiesForState } from '@/lib/indianLocations';
import { formatCurrency } from '@/lib/utils';

export default function PlayerDashboardView() {
  const router = useRouter();
  const { authReady, token, isPlayer, logout, updateAuthUser } = useAuth();

  const [data, setData] = useState<PlayerMeDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedTokenRef = useRef<string | null>(null);

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [partnerModalTarget, setPartnerModalTarget] = useState<ConfirmPartnerTarget | null>(null);
  const [resubmitContext, setResubmitContext] = useState<RetryPaymentModalContext | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('MALE');
  const [stateVal, setStateVal] = useState('Haryana');
  const [cityVal, setCityVal] = useState('');
  const [clubName, setClubName] = useState('');

  const loadDashboard = useCallback(async (activeToken?: string | null) => {
    const authToken = activeToken ?? token;
    if (!authToken) return;

    try {
      setLoading(true);
      setError(null);
      const res = await fetchPlayerMe(authToken);
      setData(res);

      const p = res.player;
      setFullName(p.full_name || '');
      setPhone(p.phone || '');
      setDob(p.dob ? String(p.dob).slice(0, 10) : '');
      setGender(p.gender || 'MALE');
      setStateVal(p.state || 'Haryana');
      setCityVal(p.city || '');
      setClubName(p.club_name ?? '');
    } catch (err: any) {
      console.error('[PlayerDashboard] GET /api/v1/players/me error:', err);
      if (err.status === 401 || err.status === 403) {
        logout();
        router.replace('/login?role=player&redirect=/player/dashboard');
        return;
      }
      const detailText =
        typeof err?.detail === 'string' && err.detail.trim()
          ? err.detail
          : err?.message || 'Failed to load player dashboard.';
      setError(detailText);
    } finally {
      setLoading(false);
    }
  }, [token, logout, router]);

  useEffect(() => {
    if (!authReady) return;

    if (!token) {
      hasLoadedTokenRef.current = null;
      router.replace('/login?role=player&redirect=/player/dashboard');
      return;
    }
    if (!isPlayer) {
      hasLoadedTokenRef.current = null;
      router.replace('/admin');
      return;
    }
    if (hasLoadedTokenRef.current === token) return;
    hasLoadedTokenRef.current = token;

    loadDashboard(token);
  }, [authReady, token, isPlayer, loadDashboard, router]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await updatePlayerMe(
        {
          full_name: fullName.trim(),
          phone: phone.trim(),
          dob,
          gender,
          state: stateVal,
          city: cityVal.trim(),
          club_name: clubName.trim() || '',
        },
        token || undefined
      );
      setData((prev) => (prev ? { ...prev, player: updated } : prev));
      updateAuthUser({
        full_name: updated.full_name,
        phone: updated.phone,
        dob: String(updated.dob),
        gender: updated.gender,
        state: updated.state,
        city: updated.city,
        club_name: updated.club_name,
      });
      setEditing(false);
      setSaveToast('✓ Player profile updated successfully!');
      setTimeout(() => setSaveToast(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (!authReady || (loading && !data && !error)) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin mb-4" />
        <p className="text-slate-400 text-sm font-medium">Loading Player Hub...</p>
      </div>
    );
  }

  if (!token || !isPlayer) {
    return null;
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-red-500/30 space-y-4 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-white">Unable to Load Player Hub</h2>
          <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
            {error}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => loadDashboard(token)}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const player = data?.player;
  const registrations = data?.entries ?? data?.registrations ?? [];
  const matches = data?.upcoming_matches || [];
  const suggestedCities = getSuggestedCitiesForState(stateVal);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              {(player?.full_name || 'P').charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white">
                  {player?.full_name || 'Player Profile'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider">
                  Player
                </span>
              </div>
              <p className="text-xs text-slate-400 flex flex-wrap items-center gap-3 mt-1">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  {[player?.city, player?.state].filter(Boolean).join(', ') || 'Location not set'}
                </span>
                {player?.club_name ? (
                  <span className="flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-amber-400" />
                    {player.club_name}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-md"
            >
              Browse Tournaments
            </Link>
            <button
              type="button"
              onClick={() => loadDashboard(token)}
              className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition"
              title="Refresh Dashboard"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Alerts */}
        {saveToast && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{saveToast}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 5 Cols: Player Profile Card & Edit Form */}
          <section className="lg:col-span-5 p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-400" />
                My Player Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-xs font-bold text-slate-300 hover:text-white flex items-center gap-1 transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-emerald-400" />
                {editing ? 'Cancel' : 'Edit Profile'}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                      DOB
                    </label>
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                      State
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
                    <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      required
                      list="profile-city-options"
                      value={cityVal}
                      onChange={(e) => setCityVal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                    />
                    <datalist id="profile-city-options">
                      {suggestedCities.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Club / Academy
                  </label>
                  <input
                    type="text"
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="e.g. Surjit Badminton Academy"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving Changes...' : 'Save Profile'}
                </button>
              </form>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </span>
                  <span className="font-bold text-white">{player?.email}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> Phone
                  </span>
                  <span className="font-bold text-white">{player?.phone}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Date of Birth
                  </span>
                  <span className="font-bold text-white">{player?.dob ? String(player.dob).slice(0, 10) : '—'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400">Gender</span>
                  <span className="font-bold text-white">{player?.gender}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> State / City
                  </span>
                  <span className="font-bold text-emerald-400">
                    {[player?.city, player?.state].filter(Boolean).join(', ') || '—'}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" /> Club / Academy
                  </span>
                  <span className="font-bold text-white">{player?.club_name || 'Independent'}</span>
                </div>
              </div>
            )}
          </section>

          {/* Right 7 Cols: Registrations & Upcoming Matches */}
          <div className="lg:col-span-7 space-y-6">
            {/* Registrations & Payment Approvals */}
            <section className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-400" />
                  My Tournament Registrations &amp; Payments ({registrations.length})
                </h2>
              </div>

              {registrations.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <p className="text-xs text-slate-400">
                    You have not registered for any tournaments yet.
                  </p>
                  <Link
                    href="/"
                    className="inline-block px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold hover:bg-emerald-500/20 transition"
                  >
                    Explore Open Tournaments →
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const pendingByTourney = new Map<
                      string,
                      { title: string; slug: string; entries: PlayerRegistrationItem[]; totalFee: number }
                    >();
                    for (const r of registrations) {
                      const eff =
                        r.payment_status ||
                        (r.verification_status === 'APPROVED'
                          ? 'APPROVED'
                          : r.verification_status === 'REJECTED'
                          ? 'PAYMENT_PENDING'
                          : 'PAYMENT_DONE');
                      if (eff === 'PAYMENT_PENDING') {
                        const existing = pendingByTourney.get(r.tournament_id) || {
                          title: r.tournament_title,
                          slug: r.tournament_slug,
                          entries: [],
                          totalFee: 0,
                        };
                        existing.entries.push(r);
                        existing.totalFee += Number(r.entry_fee || 0);
                        pendingByTourney.set(r.tournament_id, existing);
                      }
                    }

                    const multiPendingGroups = Array.from(pendingByTourney.entries()).filter(
                      ([, grp]) => grp.entries.length > 1
                    );

                    return (
                      <>
                        {multiPendingGroups.map(([tid, grp]) => (
                          <div
                            key={`pay-all-${tid}`}
                            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="text-xs text-rose-200">
                              <span className="font-black text-white">{grp.title}:</span>{' '}
                              {grp.entries.length} pending categories awaiting payment (total{' '}
                              <span className="font-black text-amber-300">
                                {formatCurrency(grp.totalFee)}
                              </span>
                              )
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setResubmitContext({
                                  tournamentTitle: grp.title,
                                  tournamentSlug: grp.slug,
                                  pendingEntries: grp.entries,
                                  initialSelectedIds: grp.entries.map((e) => e.entry_id),
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition shrink-0"
                            >
                              Pay All Pending Categories ({formatCurrency(grp.totalFee)})
                            </button>
                          </div>
                        ))}
                      </>
                    );
                  })()}
                  {registrations.map((reg) => {
                    const effPaymentStatus =
                      reg.payment_status ||
                      (reg.verification_status === 'APPROVED'
                        ? 'APPROVED'
                        : reg.verification_status === 'REJECTED'
                        ? 'PAYMENT_PENDING'
                        : 'PAYMENT_DONE');
                    const isApproved = effPaymentStatus === 'APPROVED';
                    const isRejected = effPaymentStatus === 'PAYMENT_PENDING';
                    return (
                      <div
                        key={reg.entry_id}
                        className={`p-4 rounded-xl bg-slate-950 border space-y-2.5 ${
                          isRejected ? 'border-rose-500/40' : 'border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold">
                              {reg.category_code}
                            </span>
                            <span className="text-xs font-bold text-white">{reg.tournament_title}</span>
                            {reg.event_type !== 'SINGLES' && reg.partner_confirmed === false && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase">
                                Unconfirmed Partner
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {reg.category_name}
                            {reg.player2_name ? ` • Partner: ${reg.player2_name}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Fee: {formatCurrency(reg.entry_fee)}
                            {reg.utr_number ? ` • UTR: ${reg.utr_number}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          {reg.event_type !== 'SINGLES' && reg.partner_confirmed === false && (
                            <button
                              type="button"
                              onClick={() =>
                                setPartnerModalTarget({
                                  entryId: reg.entry_id,
                                  categoryCode: reg.category_code,
                                  categoryName: reg.category_name,
                                  player1Name: player?.full_name || 'Player 1',
                                  player1Dob: reg.player1_dob || player?.dob,
                                  ageCutoffDate: reg.tournament_age_cutoff_date,
                                  minIndividualAge: reg.min_individual_age,
                                  minCombinedAge: reg.min_combined_age,
                                  defaultGender: reg.category_code.startsWith('WD') ? 'FEMALE' : 'MALE',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[10px] font-black uppercase transition"
                            >
                              <UserPlus className="w-3 h-3" />
                              Add Partner Details
                            </button>
                          )}
                          {isApproved ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase">
                              <CheckCircle2 className="w-3 h-3" /> Payment Accepted
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase">
                              <XCircle className="w-3 h-3" /> Payment Rejected — Payment Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-black uppercase">
                              <Clock className="w-3 h-3" /> Payment Done (Under Review)
                            </span>
                          )}
                          {isRejected && (
                            <button
                              type="button"
                              onClick={() => {
                                const sameTournamentPending = registrations.filter(
                                  (r) =>
                                    r.tournament_id === reg.tournament_id &&
                                    (r.payment_status ||
                                      (r.verification_status === 'REJECTED' ? 'PAYMENT_PENDING' : 'PAYMENT_DONE')) ===
                                      'PAYMENT_PENDING'
                                );
                                setResubmitContext({
                                  tournamentTitle: reg.tournament_title,
                                  tournamentSlug: reg.tournament_slug,
                                  pendingEntries:
                                    sameTournamentPending.length > 0 ? sameTournamentPending : [reg],
                                  initialSelectedIds: [reg.entry_id],
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black transition shadow-sm"
                            >
                              Retry Payment
                            </button>
                          )}
                          <Link
                            href={`/t/${reg.tournament_slug}/draws?category=${encodeURIComponent(reg.category_code)}`}
                            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-white transition"
                            title="View Draws"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                        </div>

                        {isRejected && (
                          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-rose-300">Organizer Comment: </span>
                              {reg.rejection_comment ||
                                'Payment verification rejected / incomplete. Your tournament spot is active — please pay the category fee and submit a fresh UTR.'}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Upcoming Bracket Matches */}
            <section className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Swords className="w-4 h-4 text-amber-400" />
                  Upcoming &amp; Live Matches ({matches.length})
                </h2>
              </div>

              {matches.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
                  No scheduled bracket matches found yet. Once draws are published for your tournament, your matches will appear here.
                </div>
              ) : (
                <div className="space-y-3">
                  {matches.map((m) => (
                    <div
                      key={m.match_id}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[10px] font-bold">
                            R{m.round_number} • M{m.match_number}
                          </span>
                          {m.category_code && (
                            <span className="text-xs font-bold text-emerald-400">{m.category_code}</span>
                          )}
                          {m.tournament_title && (
                            <span className="text-xs text-slate-400 truncate max-w-[200px]">
                              {m.tournament_title}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-white">
                          vs. {m.opponent_name}
                          {m.partner_name ? ` (Partner: ${m.partner_name})` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-mono">
                          {m.court_number || 'TBD Court'}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold">
                          {m.score_text || m.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {partnerModalTarget && (
        <ConfirmPartnerModal
          target={partnerModalTarget}
          token={token || undefined}
          onClose={() => setPartnerModalTarget(null)}
          onConfirmed={(updatedEntry) => {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    registrations: prev.registrations.map((r) =>
                      r.entry_id === partnerModalTarget.entryId
                        ? {
                            ...r,
                            partner_confirmed: true,
                            player2_name: updatedEntry.player2_name,
                            player2_phone: updatedEntry.player2_phone,
                            player2_dob: updatedEntry.player2_dob,
                            player2_id: updatedEntry.player2_id,
                          }
                        : r
                    ),
                  }
                : prev
            );
            setPartnerModalTarget(null);
            setSaveToast(`✓ Partner confirmed as ${updatedEntry.player2_name}!`);
            setTimeout(() => setSaveToast(null), 4000);
          }}
        />
      )}
      {resubmitContext && (
        <ResubmitPaymentModal
          context={resubmitContext}
          onClose={() => setResubmitContext(null)}
          onSuccess={(updated) => {
            const updatedSet = new Set(updated.entry_ids || []);
            const applyPatch = (items: PlayerRegistrationItem[] = []) =>
              items.map((r) =>
                updatedSet.has(r.entry_id)
                  ? {
                      ...r,
                      payment_id: updated.payment_id,
                      utr_number: updated.utr_number,
                      screenshot_url: updated.screenshot_url || r.screenshot_url,
                      payment_status: 'PAYMENT_DONE',
                      verification_status: 'PENDING',
                      rejection_comment: null,
                    }
                  : r
              );

            setData((prev) =>
              prev
                ? {
                    ...prev,
                    registrations: applyPatch(prev.registrations),
                    entries: prev.entries ? applyPatch(prev.entries) : undefined,
                  }
                : prev
            );
            setSaveToast(
              `✓ UTR submitted for ${updated.entry_ids.length} ${
                updated.entry_ids.length === 1 ? 'category' : 'categories'
              }! Status is now Payment Done (Under Review).`
            );
            setTimeout(() => setSaveToast(null), 4000);
          }}
        />
      )}
    </div>
  );
}
