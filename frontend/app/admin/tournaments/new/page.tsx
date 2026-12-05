'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  Calendar,
  MapPin,
  Clock,
  Sparkles,
  Shield,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Copy,
  PlusCircle,
  HelpCircle,
  Check,
  CreditCard,
  QrCode,
  Users,
  Building,
  Tag,
  Zap,
  Flame,
  Award,
  ExternalLink
} from 'lucide-react';
import LocationAutocomplete, { LocationSuggestion } from '@/components/LocationAutocomplete';
import OrganizerAuthGuard from '@/components/OrganizerAuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  createTournament,
  cloneTournament,
  fetchAdminTournaments,
  Tournament
} from '@/lib/api';

function CreateOrCloneTournamentWizardInner() {
  const router = useRouter();
  const { token: authToken, user: authUser, isOrganizer, logout } = useAuth();
  const organizerEmail = isOrganizer && authUser?.email ? authUser.email : '';

  // Wizard Mode: 'CREATE' or 'CLONE'
  const [wizardMode, setWizardMode] = useState<'CREATE' | 'CLONE'>('CREATE');

  // Wizard Step for Create Mode: 1 to 4
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Existing tournaments list for cloning
  const [existingTournaments, setExistingTournaments] = useState<Tournament[]>([]);
  const [selectedCloneSourceSlug, setSelectedCloneSourceSlug] = useState<string>('');

  // Form State: Create Mode
  const [presetTemplate, setPresetTemplate] = useState<'VETERANS_37' | 'OPEN_JUNIOR_SENIOR' | 'CUSTOM'>('VETERANS_37');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string | null>(null);
  const [venue, setVenue] = useState('');
  const [startDate, setStartDate] = useState('2027-02-18');
  const [endDate, setEndDate] = useState('2027-02-20');
  const [registrationDeadline, setRegistrationDeadline] = useState('2027-02-15T23:59');
  const [ageCutoffDate, setAgeCutoffDate] = useState('2027-12-31');
  const [upiIds, setUpiIds] = useState<string[]>([]);
  const [newUpiInput, setNewUpiInput] = useState('');
  const [maxNonMixed, setMaxNonMixed] = useState(3);
  const [maxMixed, setMaxMixed] = useState(1);

  // Form State: Clone Mode
  const [cloneTitle, setCloneTitle] = useState('');
  const [cloneSlug, setCloneSlug] = useState('');
  const [cloneStartDate, setCloneStartDate] = useState('2027-12-17');
  const [cloneEndDate, setCloneEndDate] = useState('2027-12-19');
  const [cloneDeadline, setCloneDeadline] = useState('2027-12-14T23:59');
  const [cloneCutoffDate, setCloneCutoffDate] = useState('2027-12-31');

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdTournamentResult, setCreatedTournamentResult] = useState<Tournament | null>(null);

  // 1. Load organizer tournaments for 1-click cloner (auth enforced by OrganizerAuthGuard)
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
        console.error('Error fetching tournaments for cloner:', err);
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

  // Auto-generate slug when title changes
  const handleTitleChange = (val: string) => {
    setTitle(val);
    const generatedSlug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    setSlug(generatedSlug);
  };

  const handleCloneTitleChange = (val: string) => {
    setCloneTitle(val);
    const generatedSlug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    setCloneSlug(generatedSlug);
  };

  // Ensure user has valid organizer token before action
  const getOrAcquireToken = async (): Promise<string> => {
    if (authToken && isOrganizer) return authToken;
    router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
    throw new Error('Organizer authentication required. Please sign in.');
  };

  // Handle location suggestion selection from OpenStreetMap / Geoapify
  const handleLocationSelect = (loc: LocationSuggestion) => {
    setVenueAddress(loc.venue_address);
    if (loc.city) {
      setCity(loc.city);
    }
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setGoogleMapsUrl(loc.google_maps_url);

    // If venue name is empty, auto-populate with suggestion name
    if (!venueName.trim() && loc.name) {
      setVenueName(loc.name);
    }
  };

  // Handle Create Tournament Submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim() || !slug.trim()) {
      setErrorMsg('Please enter a tournament title and valid URL slug.');
      return;
    }

    try {
      setSubmitting(true);
      const token = await getOrAcquireToken();

      const fullVenue =
        venueName.trim() && venueAddress.trim()
          ? `${venueName.trim()}, ${venueAddress.trim()}`
          : venueName.trim() || venueAddress.trim() || venue.trim() || 'TBD';

      const effectiveUpis =
        upiIds.length > 0
          ? upiIds
          : newUpiInput.trim()
          ? [newUpiInput.trim()]
          : [];
      if (effectiveUpis.length === 0) {
        setErrorMsg('Please add at least one Organizer UPI ID in Step 3.');
        setSubmitting(false);
        return;
      }

      const payload = {
        title: title.trim(),
        slug: slug.trim(),
        venue: fullVenue,
        venue_name: venueName.trim(),
        venue_address: venueAddress.trim(),
        city: city.trim(),
        latitude: latitude,
        longitude: longitude,
        google_maps_url: googleMapsUrl,
        start_date: startDate,
        end_date: endDate,
        registration_deadline: new Date(registrationDeadline).toISOString(),
        age_cutoff_date: ageCutoffDate,
        upi_ids: effectiveUpis,
        max_non_mixed_events: maxNonMixed,
        max_mixed_events: maxMixed,
        status: 'OPEN',
        preset_template: presetTemplate
      };

      const result = await createTournament(payload, token);
      setCreatedTournamentResult(result);
    } catch (err: any) {
      console.error('Creation failed:', err);
      if (err?.status === 401 || err?.status === 403) {
        logout();
        router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
        return;
      }
      setErrorMsg(err.message || 'Failed to create tournament.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle 1-Click Clone Submit
  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!cloneTitle.trim() || !cloneSlug.trim()) {
      setErrorMsg('Please enter a new title and URL slug for the cloned event.');
      return;
    }

    try {
      setSubmitting(true);
      const token = await getOrAcquireToken();

      const payload = {
        new_title: cloneTitle.trim(),
        new_slug: cloneSlug.trim(),
        start_date: cloneStartDate,
        end_date: cloneEndDate,
        registration_deadline: new Date(cloneDeadline).toISOString(),
        age_cutoff_date: cloneCutoffDate
      };

      const result = await cloneTournament(selectedCloneSourceSlug, payload, token);
      setCreatedTournamentResult(result);
    } catch (err: any) {
      console.error('Cloning failed:', err);
      if (err?.status === 401 || err?.status === 403) {
        logout();
        router.replace('/login?role=organizer&redirect=/admin/tournaments/new');
        return;
      }
      setErrorMsg(err.message || 'Failed to clone tournament.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* 1. TOP HEADER */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group text-slate-300 hover:text-white transition-colors">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span className="text-xs font-semibold">Back to Discovery</span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <Trophy className="w-4 h-4 text-emerald-400" />
            </div>
            <span className="text-sm font-black text-white">
              Shuttle<span className="text-emerald-400">Pro</span> Wizard
            </span>
          </div>

          {organizerEmail && (
            <div className="text-xs text-slate-400 font-mono hidden sm:block">
              Organizer: <strong className="text-emerald-400">{organizerEmail}</strong>
            </div>
          )}
        </div>
      </header>

      {/* 2. SUCCESS SCREEN */}
      {createdTournamentResult ? (
        <main className="flex-1 max-w-3xl mx-auto px-4 py-16 w-full">
          <div className="bg-slate-900/90 border border-emerald-500/40 rounded-3xl p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-emerald-400 flex items-center justify-center mx-auto mb-6 animate-bounce">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-3 py-1 rounded-full mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Tournament Published &amp; Live
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold text-white mb-3">
              {createdTournamentResult.title}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto mb-8">
              Your tournament is officially active with <strong>{createdTournamentResult.categories?.length || 37} categories</strong>, direct zero-fee UPI checkout, and automated BWF seeding.
            </p>

            {/* QUICK LINK ACTIONS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto mb-8">
              <Link
                href={`/t/${createdTournamentResult.slug}`}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs p-3.5 rounded-xl shadow-lg shadow-emerald-500/20 transition-all flex flex-col items-center justify-center gap-1 text-center"
              >
                <Users className="w-4 h-4" />
                <span>Public Storefront</span>
              </Link>

              <Link
                href={`/admin/tournaments/${createdTournamentResult.slug}`}
                className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs p-3.5 rounded-xl border border-slate-700 transition-all flex flex-col items-center justify-center gap-1 text-center"
              >
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>Admin Dashboard</span>
              </Link>

              <Link
                href={`/t/${createdTournamentResult.slug}/draws`}
                className="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs p-3.5 rounded-xl border border-slate-700 transition-all flex flex-col items-center justify-center gap-1 text-center"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Live Draws View</span>
              </Link>
            </div>

            <button
              onClick={() => {
                setCreatedTournamentResult(null);
                setTitle('');
                setSlug('');
                setCurrentStep(1);
              }}
              className="text-xs text-slate-400 hover:text-white transition-colors underline underline-offset-4"
            >
              Host Another Tournament
            </button>
          </div>
        </main>
      ) : (
        /* 3. WIZARD CONTAINER */
        <main className="flex-1 max-w-4xl mx-auto px-4 py-8 sm:py-12 w-full">
          {/* TITLE & MODE SWITCHER */}
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight mb-3">
              Host a Badminton Tournament
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mb-6">
              Create an event from verified national templates or clone a previous tournament in 1-click.
            </p>

            {/* TOGGLE: CREATE VS CLONE */}
            <div className="inline-flex p-1 rounded-2xl bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => setWizardMode('CREATE')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  wizardMode === 'CREATE'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <PlusCircle className="w-4 h-4" />
                <span>Create with Preset</span>
              </button>

              <button
                type="button"
                onClick={() => setWizardMode('CLONE')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  wizardMode === 'CLONE'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Copy className="w-4 h-4" />
                <span>1-Click Cloner</span>
              </button>
            </div>
          </div>

          {/* ERROR ALERT */}
          {errorMsg && (
            <div className="bg-rose-500/15 border border-rose-500/40 text-rose-300 p-4 rounded-xl text-xs font-medium mb-6 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODE A: CREATE WITH PRESET WIZARD */}
          {/* ========================================================================= */}
          {wizardMode === 'CREATE' && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xl">
              {/* STEP PROGRESS BAR */}
              <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
                {[
                  { num: 1, label: 'Select Template' },
                  { num: 2, label: 'Event Details' },
                  { num: 3, label: 'UPI & Rules' },
                  { num: 4, label: 'Review & Publish' }
                ].map((st) => (
                  <div key={st.num} className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        currentStep === st.num
                          ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                          : currentStep > st.num
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {currentStep > st.num ? <Check className="w-3.5 h-3.5" /> : st.num}
                    </div>
                    <span
                      className={`text-xs font-semibold hidden md:inline ${
                        currentStep === st.num ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      {st.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* STEP 1: PRESET TEMPLATES */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-white mb-1">Choose a Championship Template</h3>
                    <p className="text-xs text-slate-400">
                      Templates automatically load standardized age groups, fees, and dual-tier prize brackets.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* PRESET 1: VETERANS 37 */}
                    <div
                      onClick={() => setPresetTemplate('VETERANS_37')}
                      className={`p-5 rounded-2xl border cursor-pointer transition-all ${
                        presetTemplate === 'VETERANS_37'
                          ? 'bg-emerald-950/30 border-emerald-500 ring-2 ring-emerald-500/20'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                          <Trophy className="w-3 h-3 text-emerald-400" />
                          Recommended
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            presetTemplate === 'VETERANS_37'
                              ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                              : 'border-slate-700'
                          }`}
                        >
                          {presetTemplate === 'VETERANS_37' && <Check className="w-3 h-3 font-bold" />}
                        </div>
                      </div>

                      <h4 className="text-base font-bold text-white mb-1">Veterans Badminton 37-Category Preset</h4>
                      <p className="text-xs text-slate-300 mb-4 leading-relaxed">
                        National standard veteran categories with exact age cutoff date validation.
                      </p>

                      <div className="space-y-1.5 text-[11px] text-slate-400 bg-slate-900/60 p-3 rounded-xl border border-slate-800/80">
                        <div className="flex justify-between">
                          <span>14 Singles Categories (35+ to 70+):</span>
                          <strong className="text-white">₹1,500 / entry</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>15 Men&apos;s Doubles (Std &amp; Combined 75+ to 110+):</span>
                          <strong className="text-white">₹3,000 / team</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>4 Women&apos;s &amp; 4 Mixed Doubles (35+ to 90+):</span>
                          <strong className="text-white">₹3,000 / team</strong>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-800 text-emerald-400 font-semibold">
                          <span>Prize Tiers:</span>
                          <span>8–15 teams &amp; 16+ teams</span>
                        </div>
                      </div>
                    </div>

                    {/* PRESET 2: OPEN JUNIOR & SENIOR */}
                    <div
                      onClick={() => setPresetTemplate('OPEN_JUNIOR_SENIOR')}
                      className={`p-5 rounded-2xl border cursor-pointer transition-all ${
                        presetTemplate === 'OPEN_JUNIOR_SENIOR'
                          ? 'bg-emerald-950/30 border-emerald-500 ring-2 ring-emerald-500/20'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1 bg-cyan-500/20 text-cyan-300 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                          <Flame className="w-3 h-3 text-cyan-400" />
                          Junior &amp; Open
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            presetTemplate === 'OPEN_JUNIOR_SENIOR'
                              ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                              : 'border-slate-700'
                          }`}
                        >
                          {presetTemplate === 'OPEN_JUNIOR_SENIOR' && <Check className="w-3 h-3 font-bold" />}
                        </div>
                      </div>

                      <h4 className="text-base font-bold text-white mb-1">Open Junior &amp; Senior Knockout Preset</h4>
                      <p className="text-xs text-slate-300 mb-4 leading-relaxed">
                        Junior age groups (U13, U15, U17, U19) plus Open Men&apos;s, Women&apos;s, and Mixed doubles.
                      </p>

                      <div className="space-y-1.5 text-[11px] text-slate-400 bg-slate-900/60 p-3 rounded-xl border border-slate-800/80">
                        <div className="flex justify-between">
                          <span>8 Junior Singles (Boys &amp; Girls U13-U19):</span>
                          <strong className="text-white">₹1,000 / entry</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>4 Junior Doubles (U15, U17, U19):</span>
                          <strong className="text-white">₹1,800 / team</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>5 Open Senior Events (MS, WS, MD, WD, XD):</span>
                          <strong className="text-white">₹1,500 – ₹3,000</strong>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-800 text-cyan-400 font-semibold">
                          <span>Draw Sizes:</span>
                          <span>16, 32, 64 knockouts</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-4">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm px-6 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all"
                    >
                      <span>Continue to Details</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: EVENT DETAILS */}
              {currentStep === 2 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-lg font-extrabold text-white mb-1">Event Details &amp; Schedule</h3>
                    <p className="text-xs text-slate-400">
                      Configure your tournament title, venue, and registration cutoff date.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-300 mb-1">Tournament Title *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Summer Open Badminton Championship 2027"
                        value={title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        URL Slug (Public Page Link) *
                      </label>
                      <div className="flex items-center bg-slate-950 rounded-xl border border-slate-800 focus-within:border-emerald-500 overflow-hidden px-3.5 py-2">
                        <span className="text-xs text-slate-400 select-none font-mono">shuttlepro.org/t/</span>
                        <input
                          type="text"
                          required
                          value={slug}
                          onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ''))}
                          placeholder="your-tournament-slug"
                          className="w-full bg-transparent text-emerald-400 font-mono text-xs focus:outline-none pl-1"
                        />
                      </div>
                    </div>

                    {/* Venue Name */}
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Venue Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Sportyzo Badminton Academy"
                        value={venueName}
                        onChange={(e) => setVenueName(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    {/* City (Editable manually or auto-filled) */}
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Gurgaon"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                      />
                    </div>

                    {/* Area / Full Address with OpenStreetMap Autocomplete */}
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-300">
                          Area / Full Address (OpenStreetMap Autocomplete) *
                        </label>
                        <span className="text-[10px] text-emerald-400 font-mono">
                          Free • Zero Cloud Billing
                        </span>
                      </div>
                      <LocationAutocomplete
                        value={venueAddress}
                        onChange={(val) => setVenueAddress(val)}
                        onSelectLocation={handleLocationSelect}
                        placeholder="Type area, landmark, or street address..."
                        required
                      />

                      {/* Detected Coordinates Badge & Google Maps Link */}
                      {latitude !== null && longitude !== null && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px]">
                          <div className="flex items-center gap-1.5 text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            <span>
                              GPS: <strong className="text-white font-mono">{latitude.toFixed(4)}, {longitude.toFixed(4)}</strong>
                            </span>
                          </div>
                          {googleMapsUrl && (
                            <a
                              href={googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold transition"
                            >
                              <span>View on Google Maps</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Start Date *</label>
                      <input
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">End Date *</label>
                      <input
                        type="date"
                        required
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Registration Deadline *</label>
                      <input
                        type="datetime-local"
                        required
                        value={registrationDeadline}
                        onChange={(e) => setRegistrationDeadline(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Age Cutoff Date (Veterans &amp; Juniors) *
                      </label>
                      <input
                        type="date"
                        required
                        value={ageCutoffDate}
                        onChange={(e) => setAgeCutoffDate(e.target.value)}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 block mt-1">
                        Calculates exact player age (e.g., Dec 31 of competition year).
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm px-6 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all"
                    >
                      <span>Continue to UPI &amp; Rules</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: UPI IDS & RULES */}
              {currentStep === 3 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-lg font-extrabold text-white mb-1">Zero-Fee UPI Setup &amp; Rules</h3>
                    <p className="text-xs text-slate-400">
                      Entries pay directly to your tournament UPI ID with 0% payment gateway deductions.
                    </p>
                  </div>

                  {/* UPI IDS LIST */}
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">Direct UPI IDs *</label>
                    <div className="space-y-2 mb-3">
                      {upiIds.map((u, i) => (
                        <div key={i} className="flex items-center justify-between bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs font-mono">
                          <span className="text-emerald-400">{u}</span>
                          {upiIds.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setUpiIds(upiIds.filter((_, idx) => idx !== i))}
                              className="text-slate-400 hover:text-rose-400 font-bold"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add another UPI ID (e.g. academy@icici)"
                        value={newUpiInput}
                        onChange={(e) => setNewUpiInput(e.target.value)}
                        className="flex-1 bg-slate-950 text-white px-3 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newUpiInput.trim() && !upiIds.includes(newUpiInput.trim())) {
                            setUpiIds([...upiIds, newUpiInput.trim()]);
                            setNewUpiInput('');
                          }
                        }}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl"
                      >
                        Add UPI
                      </button>
                    </div>
                  </div>

                  {/* MULTI-EVENT LIMITS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Max Non-Mixed Categories / Player</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={maxNonMixed}
                        onChange={(e) => setMaxNonMixed(Number(e.target.value))}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 block mt-1">Default 3 non-mixed events per phone number.</span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Max Mixed Categories / Player</label>
                      <input
                        type="number"
                        min={0}
                        max={5}
                        value={maxMixed}
                        onChange={(e) => setMaxMixed(Number(e.target.value))}
                        className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-400 block mt-1">Default 1 mixed event per phone number.</span>
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="px-4 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(4)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm px-6 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all"
                    >
                      <span>Review &amp; Publish</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: REVIEW & PUBLISH */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-extrabold text-white mb-1">Review &amp; Launch Championship</h3>
                    <p className="text-xs text-slate-400">
                      Confirm event architecture before making the registration storefront live.
                    </p>
                  </div>

                  <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
                    <div className="flex justify-between pb-2 border-b border-slate-800">
                      <span className="text-slate-400">Championship Title:</span>
                      <strong className="text-white text-sm font-black">{title || 'Untitled'}</strong>
                    </div>

                    <div className="flex justify-between pb-2 border-b border-slate-800">
                      <span className="text-slate-400">Storefront URL:</span>
                      <span className="text-emerald-400 font-mono font-bold">shuttlepro.org/t/{slug || 'slug'}</span>
                    </div>

                    <div className="flex justify-between pb-2 border-b border-slate-800">
                      <span className="text-slate-400">Template / Architecture:</span>
                      <span className="text-cyan-400 font-bold">
                        {presetTemplate === 'VETERANS_37' ? 'Veterans Badminton 37-Category Preset' : 'Open Junior & Senior'}
                      </span>
                    </div>

                    <div className="flex justify-between pb-2 border-b border-slate-800">
                      <span className="text-slate-400">Tournament Dates:</span>
                      <span className="text-white font-medium">{startDate} to {endDate}</span>
                    </div>

                    <div className="flex justify-between pb-2 border-b border-slate-800">
                      <span className="text-slate-400">Age Cutoff Date:</span>
                      <span className="text-white font-mono font-bold">{ageCutoffDate}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-400">Primary UPI Receiving ID:</span>
                      <span className="text-emerald-400 font-mono font-bold">
                        {upiIds[0] || newUpiInput.trim() || 'Not set'}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="px-4 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateSubmit}
                      disabled={submitting}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm px-8 py-3 rounded-xl shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                          <span>Generating Categories &amp; Publishing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Publish Tournament Live</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODE B: 1-CLICK PAST TOURNAMENT CLONER */}
          {/* ========================================================================= */}
          {wizardMode === 'CLONE' && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xl space-y-6">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold mb-2">
                  <Zap className="w-3.5 h-3.5" />
                  1-Click Full Architecture Duplicate
                </div>
                <h3 className="text-xl font-extrabold text-white mb-1">Clone a Past Tournament</h3>
                <p className="text-xs text-slate-400">
                  Instantly duplicates all 37 age categories, entry fee tiers, prize brackets, and rules from an existing tournament.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Select Source Tournament *</label>
                  <select
                    value={selectedCloneSourceSlug}
                    onChange={(e) => setSelectedCloneSourceSlug(e.target.value)}
                    className="w-full bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-xs sm:text-sm font-medium focus:outline-none"
                  >
                    {existingTournaments.length === 0 ? (
                      <option value="">No tournaments available to clone yet</option>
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
                  <label className="block text-xs font-bold text-slate-300 mb-1">New Tournament Title *</label>
                  <input
                    type="text"
                    required
                    value={cloneTitle}
                    onChange={(e) => handleCloneTitleChange(e.target.value)}
                    className="w-full bg-slate-950 text-white px-3.5 py-2.5 rounded-xl border border-slate-800 focus:border-emerald-500 text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">New URL Slug *</label>
                  <div className="flex items-center bg-slate-950 rounded-xl border border-slate-800 focus-within:border-emerald-500 overflow-hidden px-3.5 py-2">
                    <span className="text-xs text-slate-400 select-none font-mono">shuttlepro.org/t/</span>
                    <input
                      type="text"
                      required
                      value={cloneSlug}
                      onChange={(e) => setCloneSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ''))}
                      className="w-full bg-transparent text-emerald-400 font-mono text-xs focus:outline-none pl-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">New Start Date</label>
                    <input
                      type="date"
                      value={cloneStartDate}
                      onChange={(e) => setCloneStartDate(e.target.value)}
                      className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">New End Date</label>
                    <input
                      type="date"
                      value={cloneEndDate}
                      onChange={(e) => setCloneEndDate(e.target.value)}
                      className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">New Registration Deadline</label>
                    <input
                      type="datetime-local"
                      value={cloneDeadline}
                      onChange={(e) => setCloneDeadline(e.target.value)}
                      className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">New Age Cutoff Date</label>
                    <input
                      type="date"
                      value={cloneCutoffDate}
                      onChange={(e) => setCloneCutoffDate(e.target.value)}
                      className="w-full bg-slate-950 text-white px-3.5 py-2 rounded-xl border border-slate-800 text-xs focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={handleCloneSubmit}
                  disabled={submitting}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm px-8 py-3 rounded-xl shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      <span>Cloning 37 Categories &amp; Rules...</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Clone Tournament Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

export default function CreateOrCloneTournamentWizard() {
  return (
    <OrganizerAuthGuard>
      <CreateOrCloneTournamentWizardInner />
    </OrganizerAuthGuard>
  );
}
