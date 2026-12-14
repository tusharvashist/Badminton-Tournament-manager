'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  MapPin,
  Tag,
  Trophy,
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
import { formatCurrency, formatFriendlyError } from '@/lib/utils';
import {
  EntryPaymentStatusBadge,
  MatchStatusBadge,
  PartnerStatusBadge,
} from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';

export default function PlayerDashboardView() {
  const router = useRouter();
  const { authReady, token, isPlayer, logout, updateAuthUser } = useAuth();

  const [data, setData] = useState<PlayerMeDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedTokenRef = useRef<string | null>(null);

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

  const loadDashboard = useCallback(
    async (activeToken?: string | null) => {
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
        const detailText = formatFriendlyError(err, 'Could not load player dashboard.');
        setError(detailText);
      } finally {
        setLoading(false);
      }
    },
    [token, logout, router]
  );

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
      setSaveToast('Profile saved.');
      setTimeout(() => setSaveToast(null), 4000);
    } catch (err: any) {
      setError(formatFriendlyError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (!authReady || (loading && !data && !error)) {
    return <LoadingState label="Loading Player Hub..." fullScreen />;
  }

  if (!token || !isPlayer) {
    return null;
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-rose-500/30 space-y-4 text-center">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Unable to Load Player Hub</h1>
          <InlineAlert variant="error" className="text-left">
            {error}
          </InlineAlert>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => loadDashboard(token)}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition"
            >
              Home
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

  const getEffectivePaymentStatus = (r: PlayerRegistrationItem) =>
    r.payment_status ||
    (r.verification_status === 'APPROVED'
      ? 'APPROVED'
      : r.verification_status === 'REJECTED'
      ? 'PAYMENT_PENDING'
      : 'PAYMENT_DONE');

  const multiPendingGroups = (() => {
    const pendingByTourney = new Map<
      string,
      { title: string; slug: string; entries: PlayerRegistrationItem[]; totalFee: number }
    >();
    for (const r of registrations) {
      if (getEffectivePaymentStatus(r) === 'PAYMENT_PENDING') {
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
    return Array.from(pendingByTourney.entries()).filter(([, grp]) => grp.entries.length > 1);
  })();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-slate-950 font-black text-lg flex items-center justify-center shrink-0">
              {(player?.full_name || 'P').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold text-white truncate">
                {player?.full_name || 'Player Hub'}
              </h1>
              <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  {[player?.city, player?.state].filter(Boolean).join(', ') || 'Location not set'}
                </span>
                {player?.club_name && (
                  <span className="inline-flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-amber-400" />
                    {player.club_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
            >
              Browse Tournaments
            </Link>
            <button
              type="button"
              onClick={() => loadDashboard(token)}
              aria-label="Refresh Dashboard"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {saveToast && (
          <InlineAlert variant="success" onDismiss={() => setSaveToast(null)}>
            {saveToast}
          </InlineAlert>
        )}

        {error && (
          <InlineAlert variant="error" onDismiss={() => setError(null)}>
            {error}
          </InlineAlert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Profile Card */}
          <section className="lg:col-span-4 p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-400" />
                My Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1 transition"
              >
                <Edit3 className="w-3 h-3 text-emerald-400" />
                {editing ? 'Cancel' : 'Edit'}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Phone</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">DOB</label>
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
                  <label className="block font-semibold text-slate-300 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">State</label>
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
                    <label className="block font-semibold text-slate-300 mb-1">City</label>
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
                  <label className="block font-semibold text-slate-300 mb-1">Club / Academy</label>
                  <input
                    type="text"
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="Surjit Badminton Academy"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            ) : (
              <dl className="divide-y divide-slate-800/70 text-xs">
                <div className="flex justify-between py-2 gap-2">
                  <dt className="text-slate-400">Email</dt>
                  <dd className="font-medium text-white truncate">{player?.email}</dd>
                </div>
                <div className="flex justify-between py-2 gap-2">
                  <dt className="text-slate-400">Phone</dt>
                  <dd className="font-medium text-white">{player?.phone}</dd>
                </div>
                <div className="flex justify-between py-2 gap-2">
                  <dt className="text-slate-400">DOB</dt>
                  <dd className="font-medium text-white">
                    {player?.dob ? String(player.dob).slice(0, 10) : '—'}
                  </dd>
                </div>
                <div className="flex justify-between py-2 gap-2">
                  <dt className="text-slate-400">Gender</dt>
                  <dd className="font-medium text-white">{player?.gender}</dd>
                </div>
                <div className="flex justify-between py-2 gap-2">
                  <dt className="text-slate-400">Location</dt>
                  <dd className="font-medium text-emerald-400 text-right">
                    {[player?.city, player?.state].filter(Boolean).join(', ') || '—'}
                  </dd>
                </div>
                <div className="flex justify-between pt-2 gap-2">
                  <dt className="text-slate-400">Club</dt>
                  <dd className="font-medium text-white text-right">
                    {player?.club_name || 'Independent'}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Registrations & Matches */}
          <div className="lg:col-span-8 space-y-6">
            <section className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-400" />
                  Registrations &amp; Payments ({registrations.length})
                </h2>
              </div>

              {registrations.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2.5">
                  <p className="text-xs text-slate-400">No tournament entries yet.</p>
                  <Link
                    href="/"
                    className="inline-block px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 transition"
                  >
                    Browse Tournaments
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {multiPendingGroups.map(([tid, grp]) => {
                    const grpHasRejection = grp.entries.some((e) =>
                      Boolean(e.rejection_comment && e.rejection_comment.trim())
                    );
                    return (
                      <div
                        key={`pay-all-${tid}`}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          grpHasRejection
                            ? 'bg-rose-500/10 border-rose-500/30'
                            : 'bg-amber-500/10 border-amber-500/30'
                        }`}
                      >
                        <div className={`text-xs ${grpHasRejection ? 'text-rose-200' : 'text-amber-200'}`}>
                          <strong className="text-white">{grp.title}:</strong> {grp.entries.length}{' '}
                          pending categories (
                          <span className="font-bold text-amber-300">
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
                              upiIds: grp.entries.find((e) => e.tournament_upi_ids?.length)
                                ?.tournament_upi_ids,
                              pendingEntries: grp.entries,
                              initialSelectedIds: grp.entries.map((e) => e.entry_id),
                            })
                          }
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shrink-0"
                        >
                          {grpHasRejection ? 'Pay All Pending Categories' : 'Pay All Pending Dues'} (
                          {formatCurrency(grp.totalFee)})
                        </button>
                      </div>
                    );
                  })}

                  {registrations.map((reg) => {
                    const effPaymentStatus = getEffectivePaymentStatus(reg);
                    const isPaymentPending = effPaymentStatus === 'PAYMENT_PENDING';
                    const hasRejection = Boolean(reg.rejection_comment && reg.rejection_comment.trim());

                    return (
                      <div
                        key={reg.entry_id}
                        className={`p-4 rounded-xl bg-slate-950 border space-y-3 ${
                          isPaymentPending
                            ? hasRejection
                              ? 'border-rose-500/40'
                              : 'border-amber-500/40'
                            : 'border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-bold">
                                {reg.category_code}
                              </span>
                              <span className="text-sm font-bold text-white truncate">
                                {reg.tournament_title}
                              </span>
                              {reg.event_type !== 'SINGLES' && reg.partner_confirmed === false && (
                                <PartnerStatusBadge confirmed={false} />
                              )}
                            </div>
                            <div className="text-xs text-slate-400">
                              {reg.category_name}
                              {reg.player2_name ? ` • Partner: ${reg.player2_name}` : ''}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">
                              {formatCurrency(reg.entry_fee)}
                              {reg.utr_number ? ` • UTR: ${reg.utr_number}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <EntryPaymentStatusBadge
                              status={effPaymentStatus}
                              rejectionComment={reg.rejection_comment}
                            />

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
                                    defaultGender: reg.category_code.startsWith('WD')
                                      ? 'FEMALE'
                                      : 'MALE',
                                  })
                                }
                                className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold transition"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                Add Partner
                              </button>
                            )}

                            {isPaymentPending && (
                              <button
                                type="button"
                                onClick={() => {
                                  const sameTournamentPending = registrations.filter(
                                    (r) =>
                                      r.tournament_id === reg.tournament_id &&
                                      getEffectivePaymentStatus(r) === 'PAYMENT_PENDING'
                                  );
                                  setResubmitContext({
                                    tournamentTitle: reg.tournament_title,
                                    tournamentSlug: reg.tournament_slug,
                                    upiIds: reg.tournament_upi_ids,
                                    pendingEntries:
                                      sameTournamentPending.length > 0
                                        ? sameTournamentPending
                                        : [reg],
                                    initialSelectedIds: [reg.entry_id],
                                  });
                                }}
                                className="min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
                              >
                                {hasRejection
                                  ? 'Retry Payment'
                                  : `Pay Dues (${formatCurrency(reg.entry_fee)})`}
                              </button>
                            )}

                            <Link
                              href={`/t/${reg.tournament_slug}/draws?category=${encodeURIComponent(
                                reg.category_code
                              )}`}
                              className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-white transition"
                              title="View Draws"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>

                        {isPaymentPending && hasRejection && (
                          <InlineAlert variant="error" title="Organizer Comment">
                            {reg.rejection_comment}
                          </InlineAlert>
                        )}
                        {isPaymentPending && !hasRejection && (
                          <InlineAlert variant="warning" title="Pay Later Reservation">
                            Spot reserved! Pay your pending fee via UPI to confirm your spot in the draw.
                          </InlineAlert>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Matches */}
            <section className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Swords className="w-4 h-4 text-amber-400" />
                  Upcoming &amp; Live Matches ({matches.length})
                </h2>
              </div>

              {matches.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
                  No scheduled matches yet. Matches appear here once draws are published.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {matches.map((m) => (
                    <div
                      key={m.match_id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[11px] font-bold">
                            R{m.round_number} • M{m.match_number}
                          </span>
                          {m.category_code && (
                            <span className="text-xs font-bold text-emerald-400">
                              {m.category_code}
                            </span>
                          )}
                          {m.tournament_title && (
                            <span className="text-xs text-slate-400 truncate max-w-[200px]">
                              {m.tournament_title}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-white">
                          vs. {m.opponent_name}
                          {m.partner_name ? ` (Partner: ${m.partner_name})` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <MatchStatusBadge status={m.status} courtNumber={m.court_number} />
                        {m.score_text && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-amber-300 font-mono text-xs font-bold">
                            {m.score_text}
                          </span>
                        )}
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
            setSaveToast(`Partner confirmed: ${updatedEntry.player2_name}`);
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
              `UTR submitted for ${updated.entry_ids.length} ${
                updated.entry_ids.length === 1 ? 'category' : 'categories'
              }.`
            );
            setTimeout(() => setSaveToast(null), 4500);
          }}
        />
      )}
    </div>
  );
}
