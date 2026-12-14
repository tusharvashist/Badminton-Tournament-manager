'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Shield,
  CheckCircle2,
  ArrowRight,
  Copy,
  PlusCircle,
  Check,
  Users,
  ExternalLink,
  GitBranch,
  Grid3X3,
} from 'lucide-react';
import LocationAutocomplete, { LocationSuggestion } from '@/components/LocationAutocomplete';
import OrganizerAuthGuard from '@/components/OrganizerAuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  createTournament,
  cloneTournament,
  fetchAdminTournaments,
  Tournament,
  CreateCategoryPayload,
} from '@/lib/api';
import InlineAlert from '@/components/InlineAlert';
import { formatFriendlyError } from '@/lib/utils';
import TournamentCategoriesStep, {
  buildDefaultKnockoutCategories,
  EditableCategoryItem,
} from '@/components/TournamentCategoriesStep';

function CreateOrCloneTournamentWizardInner() {
  const router = useRouter();
  const { token: authToken, isOrganizer, logout } = useAuth();

  const [wizardMode, setWizardMode] = useState<'CREATE' | 'CLONE'>('CREATE');
  const [currentStep, setCurrentStep] = useState<number>(1);

  const [existingTournaments, setExistingTournaments] = useState<Tournament[]>([]);
  const [selectedCloneSourceSlug, setSelectedCloneSourceSlug] = useState<string>('');

  // Step 1: Format, Basic Details, Dates, UPI
  const [tournamentFormat, setTournamentFormat] = useState<'KNOCKOUT' | 'LEAGUE'>('KNOCKOUT');
  const [leagueMode, setLeagueMode] = useState<'AGE_CATEGORIES' | 'POOL_TEAMS'>('AGE_CATEGORIES');
  const [poolSize, setPoolSize] = useState<6 | 7 | 8>(6);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string | null>(null);
  const [startDate, setStartDate] = useState('2027-02-18');
  const [endDate, setEndDate] = useState('2027-02-20');
  const [registrationDeadline, setRegistrationDeadline] = useState('2027-02-15T23:59');
  const [ageCutoffDate, setAgeCutoffDate] = useState('2027-12-31');
  const [upiIds, setUpiIds] = useState<string[]>([]);
  const [newUpiInput, setNewUpiInput] = useState('');
  const [maxNonMixed, setMaxNonMixed] = useState(3);
  const [maxMixed, setMaxMixed] = useState(1);

  // Step 2: Categories
  const [categories, setCategories] = useState<EditableCategoryItem[]>(() =>
    buildDefaultKnockoutCategories()
  );

  // Clone Mode
  const [cloneTitle, setCloneTitle] = useState('');
  const [cloneSlug, setCloneSlug] = useState('');
  const [cloneStartDate, setCloneStartDate] = useState('2027-12-17');
  const [cloneEndDate, setCloneEndDate] = useState('2027-12-19');
  const [cloneDeadline, setCloneDeadline] = useState('2027-12-14T23:59');
  const [cloneCutoffDate, setCloneCutoffDate] = useState('2027-12-31');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdTournamentResult, setCreatedTournamentResult] = useState<Tournament | null>(null);

  useEffect(() => {
    if (!authToken || !isOrganizer) return;

    async function loadTourneys() {
      try {
        const data = await fetchAdminTournaments(authToken!);
        setExistingTournaments(data || []);
        if (data && data.length > 0) {
          setSelectedCloneSourceSlug(data[0].slug);
        }
      } catch (err: any) {
        if (
          err.status === 401 ||
          err.status === 403 ||
          err.message?.includes('401') ||
          err.message?.toLowerCase().includes('credentials')
        ) {
          logout();
          router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
        }
      }
    }
    loadTourneys();
  }, [authToken, isOrganizer, logout, router]);

  const makeSlug = (val: string) =>
    val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

  const getOrAcquireToken = async (): Promise<string> => {
    if (authToken && isOrganizer) return authToken;
    router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
    throw new Error('Organizer sign-in required.');
  };

  const handleLocationSelect = (loc: LocationSuggestion) => {
    setVenueAddress(loc.venue_address);
    if (loc.city) setCity(loc.city);
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setGoogleMapsUrl(loc.google_maps_url);
    if (!venueName.trim() && loc.name) setVenueName(loc.name);
  };

  const getEffectiveUpis = () =>
    upiIds.length > 0 ? upiIds : newUpiInput.trim() ? [newUpiInput.trim()] : [];

  const handleGoToStep2 = () => {
    setErrorMsg(null);
    if (!title.trim() || !slug.trim()) {
      setErrorMsg('Enter a tournament title and URL slug before continuing.');
      return;
    }
    if (!venueName.trim() || !city.trim()) {
      setErrorMsg('Enter venue name and city before continuing.');
      return;
    }
    if (getEffectiveUpis().length === 0) {
      setErrorMsg('Add at least one Organizer UPI ID before continuing.');
      return;
    }
    if (tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS') {
      setCurrentStep(3);
      return;
    }
    setCurrentStep(2);
  };

  const handleGoToStep3 = () => {
    setErrorMsg(null);
    const selected = categories.filter((c) => c.selected);
    if (selected.length === 0) {
      setErrorMsg('Select at least one category to host in this tournament.');
      return;
    }
    for (const c of selected) {
      const minAge = c.min_individual_age ?? 0;
      if (c.max_individual_age !== null && c.max_individual_age < minAge) {
        setErrorMsg(
          `Category ${c.code}: Max Player Age (${c.max_individual_age}) cannot be lower than Min Player Age (${minAge}).`
        );
        return;
      }
    }
    setCurrentStep(3);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim() || !slug.trim()) {
      setErrorMsg('Enter a tournament title and URL slug.');
      setCurrentStep(1);
      return;
    }

    const effectiveUpis = getEffectiveUpis();
    if (effectiveUpis.length === 0) {
      setErrorMsg('Add at least one Organizer UPI ID.');
      setCurrentStep(1);
      return;
    }

    const isPoolTeamsLeague = tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS';
    const selectedCats = categories.filter((c) => c.selected);
    if (!isPoolTeamsLeague && selectedCats.length === 0) {
      setErrorMsg('Select at least one category to host.');
      setCurrentStep(2);
      return;
    }

    const categoriesPayload: CreateCategoryPayload[] = isPoolTeamsLeague
      ? []
      : selectedCats.map((c) => ({
          code: c.code,
          name: c.name,
          event_type: c.event_type,
          gender_rule: c.gender_rule,
          min_individual_age: c.min_individual_age ?? 0,
          max_individual_age: c.max_individual_age ?? null,
          min_combined_age: c.event_type !== 'SINGLES' ? c.min_combined_age ?? null : null,
          entry_fee: Number(c.entry_fee) || 0,
          draw_size: c.draw_size || 32,
          min_entries_required: Math.max(1, Number(c.min_entries_required) || 4),
        }));

    try {
      setSubmitting(true);
      const token = await getOrAcquireToken();
      const fullVenue =
        venueName.trim() && venueAddress.trim()
          ? `${venueName.trim()}, ${venueAddress.trim()}`
          : venueName.trim() || venueAddress.trim() || 'TBD';

      const result = await createTournament(
        {
          title: title.trim(),
          slug: slug.trim(),
          venue: fullVenue,
          venue_name: venueName.trim(),
          venue_address: venueAddress.trim(),
          city: city.trim(),
          latitude,
          longitude,
          google_maps_url: googleMapsUrl,
          start_date: startDate,
          end_date: endDate,
          registration_deadline: new Date(registrationDeadline).toISOString(),
          age_cutoff_date: ageCutoffDate,
          upi_ids: effectiveUpis,
          max_non_mixed_events: maxNonMixed,
          max_mixed_events: maxMixed,
          format: tournamentFormat,
          league_mode: tournamentFormat === 'LEAGUE' ? leagueMode : null,
          pool_size: isPoolTeamsLeague ? poolSize : null,
          status: 'OPEN',
          categories: categoriesPayload,
        },
        token
      );
      setCreatedTournamentResult(result);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        logout();
        router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
        return;
      }
      setErrorMsg(formatFriendlyError(err, 'Could not create tournament.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!cloneTitle.trim() || !cloneSlug.trim()) {
      setErrorMsg('Enter a title and URL slug for the cloned tournament.');
      return;
    }

    try {
      setSubmitting(true);
      const token = await getOrAcquireToken();
      const result = await cloneTournament(
        selectedCloneSourceSlug,
        {
          new_title: cloneTitle.trim(),
          new_slug: cloneSlug.trim(),
          start_date: cloneStartDate,
          end_date: cloneEndDate,
          registration_deadline: new Date(cloneDeadline).toISOString(),
          age_cutoff_date: cloneCutoffDate,
        },
        token
      );
      setCreatedTournamentResult(result);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        logout();
        router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
        return;
      }
      setErrorMsg(formatFriendlyError(err, 'Could not clone tournament.'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategories = categories.filter((c) => c.selected);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {createdTournamentResult ? (
        <main className="flex-1 max-w-2xl mx-auto px-4 py-10 w-full">
          <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-6 sm:p-8 text-center space-y-6">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase text-emerald-400">
                Tournament Published ({createdTournamentResult.format || tournamentFormat})
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                {createdTournamentResult.title}
              </h1>
              <p className="text-sm text-slate-400">
                {createdTournamentResult.league_mode === 'POOL_TEAMS'
                  ? `3-Pool Team Draft League active (${createdTournamentResult.pool_size || poolSize} per pool • ${(createdTournamentResult.pool_size || poolSize) * 3} total players).`
                  : `Active with ${createdTournamentResult.categories?.length || selectedCategories.length} categories and direct UPI checkout.`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {createdTournamentResult.league_mode === 'POOL_TEAMS' ? (
                <Link
                  href={`/admin/tournaments/${createdTournamentResult.slug}/league`}
                  className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs p-3 rounded-xl transition flex items-center justify-center gap-1.5"
                >
                  <Grid3X3 className="w-4 h-4" />
                  <span>Open Lucky Draw Console</span>
                </Link>
              ) : (
                <Link
                  href={`/t/${createdTournamentResult.slug}`}
                  className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs p-3 rounded-xl transition flex items-center justify-center gap-1.5"
                >
                  <Users className="w-4 h-4" />
                  <span>Storefront</span>
                </Link>
              )}
              <Link
                href={`/admin/tournaments/${createdTournamentResult.slug}`}
                className="min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs p-3 rounded-xl border border-slate-700 transition flex items-center justify-center gap-1.5"
              >
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>Console</span>
              </Link>
              <Link
                href={
                  createdTournamentResult.league_mode === 'POOL_TEAMS'
                    ? `/t/${createdTournamentResult.slug}/league`
                    : `/t/${createdTournamentResult.slug}/draws`
                }
                className="min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs p-3 rounded-xl border border-slate-700 transition flex items-center justify-center gap-1.5"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>{createdTournamentResult.league_mode === 'POOL_TEAMS' ? 'Public League' : 'Draws'}</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={() => {
                setCreatedTournamentResult(null);
                setTitle('');
                setSlug('');
                setCategories(buildDefaultKnockoutCategories());
                setCurrentStep(1);
              }}
              className="min-h-[44px] px-4 text-xs text-slate-400 hover:text-white underline underline-offset-4"
            >
              Create Another Tournament
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-3xl mx-auto px-4 py-6 sm:py-8 w-full space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                My Tournaments
              </Link>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Create Tournament</h1>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 self-start">
              <button
                type="button"
                onClick={() => {
                  setWizardMode('CREATE');
                  setErrorMsg(null);
                }}
                className={`min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                  wizardMode === 'CREATE'
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                New Event
              </button>
              <button
                type="button"
                onClick={() => {
                  setWizardMode('CLONE');
                  setErrorMsg(null);
                }}
                className={`min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                  wizardMode === 'CLONE'
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Copy className="w-3.5 h-3.5" />
                Clone Past
              </button>
            </div>
          </div>

          {errorMsg && (
            <InlineAlert variant="error" onDismiss={() => setErrorMsg(null)}>
              {errorMsg}
            </InlineAlert>
          )}

          {wizardMode === 'CREATE' ? (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-7 space-y-6">
              {/* 3-Step Indicator */}
              <div className="grid grid-cols-3 gap-2 pb-4 border-b border-slate-800">
                {[
                  { num: 1, label: 'Format & Details' },
                  { num: 2, label: 'Categories' },
                  { num: 3, label: 'Review & Publish' },
                ].map((st) => (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => setCurrentStep(st.num)}
                    className="min-h-[44px] flex items-center gap-2 text-left"
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        currentStep === st.num
                          ? 'bg-emerald-500 text-slate-950'
                          : currentStep > st.num
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {currentStep > st.num ? <Check className="w-3.5 h-3.5" /> : st.num}
                    </span>
                    <span
                      className={`text-xs font-semibold truncate ${
                        currentStep === st.num ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      {st.label}
                    </span>
                  </button>
                ))}
              </div>

              {currentStep === 1 && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-white">1. Format, Details &amp; UPI</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Pick your tournament format, event dates, and payment UPI IDs.
                    </p>
                  </div>

                  {/* Format Selector */}
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-300">
                      Tournament Format *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setTournamentFormat('KNOCKOUT')}
                        className={`p-4 rounded-xl border text-left transition space-y-2 min-h-[88px] ${
                          tournamentFormat === 'KNOCKOUT'
                            ? 'bg-emerald-500/10 border-emerald-500'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                            <GitBranch className="w-4 h-4" />
                            Knockout
                          </span>
                          {tournamentFormat === 'KNOCKOUT' && (
                            <Check className="w-4 h-4 text-emerald-400" />
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          Single-elimination bracket draws with seeding, BYEs, and prefilled Open +
                          Veteran categories.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTournamentFormat('LEAGUE')}
                        className={`p-4 rounded-xl border text-left transition space-y-2 min-h-[88px] ${
                          tournamentFormat === 'LEAGUE'
                            ? 'bg-emerald-500/10 border-emerald-500'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400">
                            <Grid3X3 className="w-4 h-4" />
                            League
                          </span>
                          {tournamentFormat === 'LEAGUE' && (
                            <Check className="w-4 h-4 text-emerald-400" />
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          Host either Age-Wise Categories or a 3-Pool (A, B, C) Team Lucky Draw with
                          Group Stage &amp; Crossover Knockouts.
                        </p>
                      </button>
                    </div>

                    {tournamentFormat === 'LEAGUE' && (
                      <div className="p-4 rounded-xl bg-slate-950/80 border border-cyan-500/30 space-y-4">
                        <div className="space-y-2">
                          <label className="block text-xs font-semibold text-cyan-300">
                            League Structure *
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => setLeagueMode('AGE_CATEGORIES')}
                              className={`min-h-[68px] p-3.5 rounded-xl border text-left transition space-y-1 ${
                                leagueMode === 'AGE_CATEGORIES'
                                  ? 'bg-cyan-500/15 border-cyan-400'
                                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-white">
                                <span>Age-Wise Categories</span>
                                {leagueMode === 'AGE_CATEGORIES' && (
                                  <Check className="w-4 h-4 text-cyan-400" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                Standard Singles/Doubles/Mixed age divisions with league format.
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => setLeagueMode('POOL_TEAMS')}
                              className={`min-h-[68px] p-3.5 rounded-xl border text-left transition space-y-1 ${
                                leagueMode === 'POOL_TEAMS'
                                  ? 'bg-cyan-500/15 border-cyan-400'
                                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-white">
                                <span>3-Pool Team Draft (Pools A, B, C)</span>
                                {leagueMode === 'POOL_TEAMS' && (
                                  <Check className="w-4 h-4 text-cyan-400" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                Live Lucky Draw pairing Pool A captains with Pool B &amp; C players,
                                Group 1/2 round-robin &amp; crossover knockouts.
                              </p>
                            </button>
                          </div>
                        </div>

                        {leagueMode === 'POOL_TEAMS' && (
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-300">
                              Players Per Pool (A, B, C) *
                            </label>
                            <div className="grid grid-cols-3 gap-2.5">
                              {([
                                { size: 6 as const, total: 18 },
                                { size: 7 as const, total: 21 },
                                { size: 8 as const, total: 24 },
                              ]).map((opt) => (
                                <button
                                  key={opt.size}
                                  type="button"
                                  onClick={() => setPoolSize(opt.size)}
                                  className={`min-h-[56px] p-3 rounded-xl border text-center transition ${
                                    poolSize === opt.size
                                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="text-sm font-extrabold">{opt.size} / pool</div>
                                  <div className="text-[11px] text-emerald-300">
                                    {opt.total} players total
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Basic Info & Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Summer Open Badminton Championship 2027"
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          setSlug(makeSlug(e.target.value));
                        }}
                        className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        URL Slug *
                      </label>
                      <div className="min-h-[44px] flex items-center bg-slate-950 rounded-xl border border-slate-800 focus-within:border-emerald-500 px-3.5 py-2">
                        <span className="text-xs text-slate-500 font-mono">/t/</span>
                        <input
                          type="text"
                          required
                          value={slug}
                          onChange={(e) =>
                            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ''))
                          }
                          placeholder="your-tournament-slug"
                          className="w-full bg-transparent text-emerald-400 font-mono text-xs focus:outline-none pl-1"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Venue Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Sportyzo Badminton Academy"
                        value={venueName}
                        onChange={(e) => setVenueName(e.target.value)}
                        className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Gurgaon"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Address *
                      </label>
                      <LocationAutocomplete
                        value={venueAddress}
                        onChange={(val) => setVenueAddress(val)}
                        onSelectLocation={handleLocationSelect}
                        placeholder="Type area, landmark, or street address..."
                        required
                      />
                      {latitude !== null && longitude !== null && googleMapsUrl && (
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-mono">
                            {latitude.toFixed(4)}, {longitude.toFixed(4)}
                          </span>
                          <a
                            href={googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                          >
                            View Map <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>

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

                  {/* UPI IDs & Entry Limits */}
                  <div className="pt-2 border-t border-slate-800 space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Organizer UPI IDs *
                      </label>
                      {upiIds.length > 0 && (
                        <div className="space-y-1.5 mb-2.5">
                          {upiIds.map((u, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs font-mono"
                            >
                              <span className="text-emerald-400 truncate">{u}</span>
                              <button
                                type="button"
                                onClick={() => setUpiIds(upiIds.filter((_, idx) => idx !== i))}
                                className="min-h-[44px] px-2 text-slate-400 hover:text-rose-400"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="academy@icici"
                          value={newUpiInput}
                          onChange={(e) => setNewUpiInput(e.target.value)}
                          className="flex-1 min-h-[44px] bg-slate-950 text-white px-3 py-2 rounded-xl border border-slate-800 text-sm sm:text-xs focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newUpiInput.trim() && !upiIds.includes(newUpiInput.trim())) {
                              setUpiIds([...upiIds, newUpiInput.trim()]);
                              setNewUpiInput('');
                            }
                          }}
                          className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl"
                        >
                          Add
                        </button>
                      </div>
                    </div>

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
                          onChange={(e) => setMaxNonMixed(Number(e.target.value) || 3)}
                          className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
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
                          onChange={(e) => setMaxMixed(Number(e.target.value) || 0)}
                          className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={handleGoToStep2}
                      className="min-h-[44px] w-full sm:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <span>
                        {tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS'
                          ? 'Next: Review & Publish'
                          : 'Next: Categories'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {currentStep === 2 && (
                <div className="space-y-5">
                  <TournamentCategoriesStep
                    format={tournamentFormat}
                    categories={categories}
                    onChange={setCategories}
                  />

                  <div className="flex flex-col-reverse sm:flex-row justify-between gap-2 pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleGoToStep3}
                      className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Next: Review ({selectedCategories.length} Categories)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {currentStep === 3 && (
                <div className="space-y-4">
                  <h2 className="text-base font-bold text-white">3. Review &amp; Publish</h2>
                  <dl className="bg-slate-950 border border-slate-800 rounded-xl p-4 divide-y divide-slate-800/70 text-xs">
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Format</dt>
                      <dd className="text-emerald-400 font-bold">
                        {tournamentFormat}
                        {tournamentFormat === 'LEAGUE'
                          ? ` • ${
                              leagueMode === 'POOL_TEAMS'
                                ? `3-Pool Team Draft (${poolSize}/pool • ${poolSize * 3} players)`
                                : 'Age-Wise Categories'
                            }`
                          : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Title</dt>
                      <dd className="text-white font-bold text-right">{title || 'Untitled'}</dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Slug</dt>
                      <dd className="text-emerald-400 font-mono truncate">/t/{slug || 'slug'}</dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Venue</dt>
                      <dd className="text-white text-right">
                        {venueName || 'TBD'} ({city || 'City'})
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Dates</dt>
                      <dd className="text-white">
                        {startDate} – {endDate}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Age Cutoff</dt>
                      <dd className="text-white font-mono">{ageCutoffDate}</dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="text-slate-400">Primary UPI</dt>
                      <dd className="text-emerald-400 font-mono">
                        {getEffectiveUpis()[0] || 'Not set'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 pt-2">
                      <dt className="text-slate-400">
                        {tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS'
                          ? 'Pool Configuration'
                          : 'Selected Categories'}
                      </dt>
                      <dd className="text-white font-bold">
                        {tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS'
                          ? `${poolSize} Captains (Pool A) + ${poolSize} Pool B + ${poolSize} Pool C`
                          : `${selectedCategories.length} active`}
                      </dd>
                    </div>
                  </dl>

                  {!(tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS') && (
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
                      <div className="text-xs font-bold text-slate-300">Category Summary</div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCategories.map((c) => (
                          <span
                            key={c.idKey}
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200"
                          >
                            <strong className="text-emerald-400 font-mono">{c.code}</strong> • ₹
                            {c.entry_fee} • Min {c.min_entries_required}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row justify-between gap-2 pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentStep(
                          tournamentFormat === 'LEAGUE' && leagueMode === 'POOL_TEAMS' ? 1 : 2
                        )
                      }
                      className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateSubmit}
                      disabled={submitting}
                      className="min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-6 py-2.5 rounded-xl transition disabled:opacity-50"
                    >
                      {submitting ? 'Publishing...' : 'Publish Tournament'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-8 space-y-5">
              <div>
                <h2 className="text-base font-bold text-white">Clone Existing Tournament</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Copy all categories, fees, and rules into a new tournament.
                </p>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Source Tournament *
                  </label>
                  <select
                    value={selectedCloneSourceSlug}
                    onChange={(e) => setSelectedCloneSourceSlug(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  >
                    {existingTournaments.length === 0 ? (
                      <option value="">No tournaments available to clone</option>
                    ) : (
                      existingTournaments.map((t) => (
                        <option key={t.id} value={t.slug}>
                          {t.title} ({t.slug})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    New Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={cloneTitle}
                    onChange={(e) => {
                      setCloneTitle(e.target.value);
                      setCloneSlug(makeSlug(e.target.value));
                    }}
                    className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    New Slug *
                  </label>
                  <div className="min-h-[44px] flex items-center bg-slate-950 rounded-xl border border-slate-800 focus-within:border-emerald-500 px-3.5 py-2">
                    <span className="text-xs text-slate-500 font-mono">/t/</span>
                    <input
                      type="text"
                      required
                      value={cloneSlug}
                      onChange={(e) =>
                        setCloneSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ''))
                      }
                      className="w-full bg-transparent text-emerald-400 font-mono text-xs focus:outline-none pl-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={cloneStartDate}
                      onChange={(e) => setCloneStartDate(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={cloneEndDate}
                      onChange={(e) => setCloneEndDate(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Registration Deadline
                    </label>
                    <input
                      type="datetime-local"
                      value={cloneDeadline}
                      onChange={(e) => setCloneDeadline(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Age Cutoff Date
                    </label>
                    <input
                      type="date"
                      value={cloneCutoffDate}
                      onChange={(e) => setCloneCutoffDate(e.target.value)}
                      className="w-full min-h-[44px] bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={handleCloneSubmit}
                  disabled={submitting || existingTournaments.length === 0}
                  className="min-h-[44px] w-full sm:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-6 py-2.5 rounded-xl transition disabled:opacity-50"
                >
                  {submitting ? 'Cloning...' : 'Clone Tournament'}
                </button>
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

export default function CreateTournamentPage() {
  return (
    <OrganizerAuthGuard>
      <CreateOrCloneTournamentWizardInner />
    </OrganizerAuthGuard>
  );
}
