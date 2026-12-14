'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Shield,
  ExternalLink,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import OrganizerAuthGuard from '@/components/OrganizerAuthGuard';
import LocationAutocomplete, { LocationSuggestion } from '@/components/LocationAutocomplete';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';
import { TournamentStatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import {
  fetchAdminDashboard,
  fetchTournamentBySlug,
  updateTournament,
  Tournament,
} from '@/lib/api';
import { formatFriendlyError } from '@/lib/utils';

function toDatetimeLocalValue(isoOrStr?: string): string {
  if (!isoOrStr) return '';
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) {
    return isoOrStr.slice(0, 16);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function EditTournamentSettingsInner() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.slug || '');
  const { token: authCtxToken, logout } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [tournamentId, setTournamentId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [ageCutoffDate, setAgeCutoffDate] = useState('');
  const [upiIds, setUpiIds] = useState<string[]>(['']);
  const [newUpiInput, setNewUpiInput] = useState('');
  const [maxNonMixed, setMaxNonMixed] = useState<number>(3);
  const [maxMixed, setMaxMixed] = useState<number>(1);
  const [tournamentFormat, setTournamentFormat] = useState<'KNOCKOUT' | 'LEAGUE'>('KNOCKOUT');
  const [status, setStatus] = useState<'DRAFT' | 'OPEN' | 'CLOSED' | 'DRAWS_LIVE' | 'COMPLETED'>(
    'OPEN'
  );

  useEffect(() => {
    if (!slug) return;
    const token =
      authCtxToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
    if (!token) return;

    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setErrorMsg(null);
        setAccessDenied(false);

        const [, tourney] = await Promise.all([
          fetchAdminDashboard(slug, token!),
          fetchTournamentBySlug(slug),
        ]);
        if (cancelled) return;

        applyLoadedTournament(tourney);
      } catch (err: any) {
        if (cancelled) return;
        if (
          err?.status === 401 ||
          err?.message?.includes('401') ||
          err?.message?.toLowerCase().includes('credentials')
        ) {
          logout();
          router.replace(
            `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/edit`)}`
          );
          return;
        }
        if (err?.status === 403 || err?.status === 404) {
          setAccessDenied(true);
        }
        setErrorMsg(formatFriendlyError(err, 'Could not load tournament settings.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [slug, authCtxToken, logout, router]);

  const applyLoadedTournament = (t: Tournament) => {
    setTournamentId(t.id || '');
    setTitle(t.title || '');
    setVenue(t.venue || '');
    setVenueName(t.venue_name || '');
    setVenueAddress(t.venue_address || '');
    setCity(t.city || '');
    setLatitude(t.latitude ?? null);
    setLongitude(t.longitude ?? null);
    setGoogleMapsUrl(t.google_maps_url ?? null);
    setStartDate(t.start_date || '');
    setEndDate(t.end_date || '');
    setRegistrationDeadline(toDatetimeLocalValue(t.registration_deadline));
    setAgeCutoffDate(t.age_cutoff_date || '');
    setUpiIds(t.upi_ids && t.upi_ids.length > 0 ? [...t.upi_ids] : ['']);
    setMaxNonMixed(t.max_non_mixed_events ?? 3);
    setMaxMixed(t.max_mixed_events ?? 1);
    setTournamentFormat(
      String(t.format || 'KNOCKOUT').toUpperCase() === 'LEAGUE' ? 'LEAGUE' : 'KNOCKOUT'
    );
    const st = String(t.status || 'OPEN').toUpperCase();
    if (['DRAFT', 'OPEN', 'CLOSED', 'DRAWS_LIVE', 'COMPLETED'].includes(st)) {
      setStatus(st as any);
    }
  };

  const handleLocationSelect = (loc: LocationSuggestion) => {
    setVenueAddress(loc.venue_address);
    if (loc.city) setCity(loc.city);
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setGoogleMapsUrl(loc.google_maps_url);
    const nextVenueName = venueName.trim() || loc.name || '';
    if (!venueName.trim() && loc.name) setVenueName(loc.name);
    if (nextVenueName && loc.venue_address) {
      setVenue(`${nextVenueName}, ${loc.venue_address}`);
    } else if (loc.venue_address) {
      setVenue(loc.venue_address);
    }
  };

  const handleUpiChange = (idx: number, val: string) => {
    setUpiIds((prev) => prev.map((u, i) => (i === idx ? val : u)));
  };

  const handleRemoveUpi = (idx: number) => {
    setUpiIds((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleAddUpi = () => {
    const clean = newUpiInput.trim();
    if (!clean) return;
    setUpiIds((prev) => {
      const nonEmpty = prev.map((u) => u.trim()).filter(Boolean);
      if (nonEmpty.includes(clean)) return prev;
      return [...nonEmpty, clean];
    });
    setNewUpiInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!title.trim()) {
      setErrorMsg('Tournament title is required.');
      return;
    }

    const derivedVenue =
      venue.trim() ||
      (venueName.trim() && venueAddress.trim()
        ? `${venueName.trim()}, ${venueAddress.trim()}`
        : venueName.trim() || venueAddress.trim());
    if (!derivedVenue) {
      setErrorMsg('Venue is required.');
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setErrorMsg('End date cannot be earlier than start date.');
      return;
    }

    const combinedUpis = [
      ...upiIds.map((u) => u.trim()),
      ...(newUpiInput.trim() ? [newUpiInput.trim()] : []),
    ].filter(Boolean);
    const uniqueUpis = Array.from(new Set(combinedUpis));
    if (uniqueUpis.length === 0) {
      setErrorMsg('Add at least one non-empty Organizer UPI ID.');
      return;
    }

    const token =
      authCtxToken ||
      (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
    if (!token) {
      router.replace(
        `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/edit`)}`
      );
      return;
    }

    try {
      setSaving(true);
      const updated = await updateTournament(
        tournamentId || slug,
        {
          title: title.trim(),
          venue: derivedVenue,
          venue_name: venueName.trim(),
          venue_address: venueAddress.trim(),
          city: city.trim(),
          latitude,
          longitude,
          google_maps_url: googleMapsUrl,
          start_date: startDate,
          end_date: endDate,
          registration_deadline: registrationDeadline
            ? new Date(registrationDeadline).toISOString()
            : undefined,
          age_cutoff_date: ageCutoffDate,
          upi_ids: uniqueUpis,
          max_non_mixed_events: maxNonMixed,
          max_mixed_events: maxMixed,
          format: tournamentFormat,
          status,
        },
        token
      );
      applyLoadedTournament(updated);
      setNewUpiInput('');
      setSuccessMsg('Tournament settings updated. Changes are now live on the storefront.');
    } catch (err: any) {
      if (err?.status === 401) {
        logout();
        router.replace(
          `/login?role=organizer&redirect=${encodeURIComponent(`/admin/tournaments/${slug}/edit`)}`
        );
        return;
      }
      setErrorMsg(formatFriendlyError(err, 'Could not save tournament settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState fullScreen label="Loading tournament settings..." />;
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <Lock className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Access Denied</h1>
          <p className="text-xs text-slate-400">
            You do not have permission to edit this tournament.
          </p>
          <Link
            href="/admin"
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
          >
            Back to My Tournaments
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-5">
        {/* Top Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="space-y-1 min-w-0">
            <Link
              href={`/admin/tournaments/${slug}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Console
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-white">Edit Settings</h1>
              <TournamentStatusBadge status={status} />
            </div>
            <p className="text-xs text-slate-400 font-mono truncate">/t/{slug}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/t/${slug}`}
              target="_blank"
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              View Storefront
            </Link>
          </div>
        </div>

        {errorMsg && (
          <InlineAlert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </InlineAlert>
        )}

        {successMsg && (
          <InlineAlert variant="success" onDismiss={() => setSuccessMsg(null)}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {successMsg}
              </span>
              <Link
                href={`/admin/tournaments/${slug}`}
                className="text-xs font-bold underline underline-offset-4 text-emerald-200 hover:text-white shrink-0"
              >
                Return to Console
              </Link>
            </div>
          </InlineAlert>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-7 space-y-6"
        >
          {/* General & Status */}
          <section className="space-y-3.5">
            <h2 className="text-sm font-bold text-white border-b border-slate-800 pb-2">
              Event Info &amp; Status
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tournament Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Summer Open Badminton Championship"
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-status"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Registration Status
                </label>
                <select
                  id="edit-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs font-semibold focus:outline-none"
                >
                  <option value="OPEN">OPEN (Accepting Entries)</option>
                  <option value="CLOSED">CLOSED (Entries Locked)</option>
                  <option value="DRAWS_LIVE">DRAWS_LIVE (Brackets Published)</option>
                  <option value="COMPLETED">COMPLETED (Finished)</option>
                  <option value="DRAFT">DRAFT (Hidden)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-format"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Format
                </label>
                <select
                  id="edit-format"
                  value={tournamentFormat}
                  onChange={(e) => setTournamentFormat(e.target.value as 'KNOCKOUT' | 'LEAGUE')}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs font-semibold focus:outline-none"
                >
                  <option value="KNOCKOUT">Knockout</option>
                  <option value="LEAGUE">League</option>
                </select>
              </div>
            </div>
          </section>

          {/* Venue */}
          <section className="space-y-3.5">
            <h2 className="text-sm font-bold text-white border-b border-slate-800 pb-2">
              Venue &amp; Location
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Display Venue *
                </label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Surjit Badminton Academy, Sector 49, Gurgaon"
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Venue Name
                </label>
                <input
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="Surjit Badminton Academy"
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Gurgaon"
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Search / Update Address
                </label>
                <LocationAutocomplete
                  value={venueAddress}
                  onChange={(val) => setVenueAddress(val)}
                  onSelectLocation={handleLocationSelect}
                  placeholder="Type area, landmark, or street address..."
                />
              </div>
            </div>
          </section>

          {/* Dates */}
          <section className="space-y-3.5">
            <h2 className="text-sm font-bold text-white border-b border-slate-800 pb-2">
              Dates &amp; Cutoff
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Start Date *
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  End Date *
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Registration Deadline *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={registrationDeadline}
                  onChange={(e) => setRegistrationDeadline(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Age Cutoff Date *
                </label>
                <input
                  type="date"
                  required
                  value={ageCutoffDate}
                  onChange={(e) => setAgeCutoffDate(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </section>

          {/* UPI IDs */}
          <section className="space-y-3.5">
            <div>
              <h2 className="text-sm font-bold text-white border-b border-slate-800 pb-2">
                Organizer UPI IDs *
              </h2>
              <p className="text-xs text-slate-400 mt-1.5">
                Used to generate dynamic UPI QR codes for player registration and fee retries. At
                least 1 UPI ID is required.
              </p>
            </div>

            <div className="space-y-2">
              {upiIds.map((upi, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`UPI ID ${idx + 1}`}
                    value={upi}
                    onChange={(e) => handleUpiChange(idx, e.target.value)}
                    placeholder="organizer@okicici"
                    className="flex-1 min-h-[44px] bg-slate-950 text-emerald-300 font-mono px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveUpi(idx)}
                    disabled={upiIds.length <= 1}
                    aria-label={`Remove UPI ID ${idx + 1}`}
                    className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 disabled:opacity-40 inline-flex items-center justify-center transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add another UPI ID (e.g., backup@ptsbi)"
                value={newUpiInput}
                onChange={(e) => setNewUpiInput(e.target.value)}
                className="flex-1 min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddUpi}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add UPI
              </button>
            </div>
          </section>

          {/* Event Entry Limits */}
          <section className="space-y-3.5">
            <h2 className="text-sm font-bold text-white border-b border-slate-800 pb-2">
              Player Entry Limits
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Max Non-Mixed Events / Player
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxNonMixed}
                  onChange={(e) => setMaxNonMixed(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Max Mixed Events / Player
                </label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={maxMixed}
                  onChange={(e) => setMaxMixed(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <Link
              href={`/admin/tournaments/${slug}`}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Back to Console
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Changes...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default function EditTournamentPage() {
  return (
    <OrganizerAuthGuard>
      <EditTournamentSettingsInner />
    </OrganizerAuthGuard>
  );
}
