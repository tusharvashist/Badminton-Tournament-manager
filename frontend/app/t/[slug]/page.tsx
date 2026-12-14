'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  Calendar,
  MapPin,
  Clock,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  X,
  Info,
  User,
  Check,
  Upload,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Smartphone,
  Layers,
  Copy,
  HelpCircle,
  Printer,
  MessageCircle,
  Compass,
} from 'lucide-react';
import {
  fetchTournamentBySlug,
  fetchPlayerMe,
  submitTournamentRegistration,
  calculateAgeOnCutoff,
  Tournament,
  Category,
  RegistrationCategoryItem,
  RegistrationSuccessResponse,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import DoublesPartnerCard, { DoublesPartnerDraft } from '@/components/DoublesPartnerCard';
import { formatDate, formatCurrency, formatFriendlyError } from '@/lib/utils';
import { TournamentStatusBadge, StatusBadge } from '@/components/StatusBadge';
import InlineAlert from '@/components/InlineAlert';
import LoadingState from '@/components/LoadingState';

const FAQ_ITEMS = [
  {
    q: 'How is the age cutoff calculated?',
    a: 'Your eligibility age is calculated on the tournament age cutoff date shown above.',
  },
  {
    q: 'How many categories can I enter?',
    a: 'Category limits are shown on the tournament summary (typically up to 3 non-mixed events and 1 mixed event).',
  },
  {
    q: 'How do combined-age doubles categories work?',
    a: 'Both partners must meet the minimum individual age, and the sum of their ages must meet the category total (e.g., 80+).',
  },
  {
    q: 'Are there any gateway fees on UPI payments?',
    a: 'No. Payments go directly to the organizer UPI ID with 0% platform fee.',
  },
];

export default function TournamentStorefrontPage() {
  const params = useParams();
  const router = useRouter();
  const rawSlug = params?.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug || '';
  const { user: authUser, token: authToken, isPlayer, updateAuthUser } = useAuth();
  const [useGuestMode, setUseGuestMode] = useState(false);

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);

  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeTab, setActiveTab] = useState<'ALL' | 'MS' | 'WS' | 'MD' | 'WD' | 'XD'>('ALL');
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);

  // Step 1: Primary Player Details
  const [p1Name, setP1Name] = useState('');
  const [p1Phone, setP1Phone] = useState('');
  const [p1Dob, setP1Dob] = useState('1988-06-15');
  const [p1City, setP1City] = useState('Gurgaon');
  const [p1Gender, setP1Gender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [clubGroup, setClubGroup] = useState('');

  // Step 2: Selected Categories
  const [selectedCats, setSelectedCats] = useState<Record<string, DoublesPartnerDraft>>({});

  // Step 3: Payment details
  const [paymentMode, setPaymentMode] = useState<'PAY_NOW' | 'PAY_LATER'>('PAY_NOW');
  const [selectedUpi, setSelectedUpi] = useState<string>('');
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<RegistrationSuccessResponse | null>(null);
  const [passCopiedToast, setPassCopiedToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasPrefilledRef = useRef(false);

  const handleShareWhatsApp = () => {
    if (!successResult) return;
    const catList = successResult.registered_categories.map((c) => c.category_code).join(', ');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareText = `I just registered for ${tournament?.title || 'Badminton Championship'}!\nCategories: ${catList}\nVenue: ${tournament?.venue || 'Arena'}\nRegister here: ${origin}/t/${slug}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
  };

  const handleCopyInviteText = () => {
    if (!successResult) return;
    const catList = successResult.registered_categories.map((c) => c.category_code).join(', ');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareText = `I just registered for ${tournament?.title || 'Badminton Championship'}!\nCategories: ${catList}\nVenue: ${tournament?.venue || 'Arena'}\nRegister here: ${origin}/t/${slug}`;
    navigator.clipboard.writeText(shareText);
    setPassCopiedToast('Invite text copied.');
    setTimeout(() => setPassCopiedToast(null), 3000);
  };

  const handlePrintPass = () => {
    if (typeof window !== 'undefined') window.print();
  };

  // Fetch tournament details immediately once slug is defined
  useEffect(() => {
    if (!slug) {
      setLoading(false);
      setNotFoundError(true);
      setError('Invalid tournament link.');
      return;
    }

    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        setNotFoundError(false);
        const data = await fetchTournamentBySlug(slug);
        if (cancelled) return;
        setTournament(data);
        if (data.upi_ids && data.upi_ids.length > 0) {
          setSelectedUpi(data.upi_ids[0]);
        }
      } catch (err: any) {
        if (cancelled) return;
        console.error('Failed to load tournament:', err);
        setNotFoundError(err?.status === 404);
        setError(formatFriendlyError(err, 'Could not load tournament details.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadSeq]);

  // Pre-fill Step 1 fields once per mount when a player token is present
  useEffect(() => {
    if (!authToken || hasPrefilledRef.current) return;
    const storedRole = typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_role') : null;
    if (!isPlayer && storedRole !== 'player') return;

    hasPrefilledRef.current = true;
    let completed = false;
    let cancelled = false;

    const applyProfile = (profile: {
      full_name?: string;
      phone?: string | null;
      dob?: string;
      city?: string;
      gender?: string;
      club_name?: string | null;
    }) => {
      if (profile.full_name) setP1Name(profile.full_name);
      if (profile.phone) setP1Phone(profile.phone);
      if (profile.dob) setP1Dob(profile.dob);
      if (profile.city) setP1City(profile.city);
      if (profile.gender === 'MALE' || profile.gender === 'FEMALE') {
        setP1Gender(profile.gender);
      }
      if (profile.club_name !== undefined) {
        setClubGroup(profile.club_name || '');
      }
    };

    if (authUser && !useGuestMode) {
      applyProfile(authUser);
    }

    (async () => {
      try {
        const res = await fetchPlayerMe(authToken);
        completed = true;
        if (cancelled || !res?.player) return;
        if (!useGuestMode) {
          applyProfile(res.player);
        }
        updateAuthUser({
          full_name: res.player.full_name,
          phone: res.player.phone,
          dob: res.player.dob,
          gender: res.player.gender,
          state: res.player.state,
          city: res.player.city,
          club_name: res.player.club_name,
        });
      } catch {
        // Ignore profile prefill failures so storefront remains usable
      }
    })();

    return () => {
      cancelled = true;
      if (!completed) {
        hasPrefilledRef.current = false;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    const deadline = tournament?.registration_deadline;
    if (!deadline) return;

    function updateCountdown() {
      const diff = Math.max(0, new Date(deadline as string).getTime() - Date.now());
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
      });
    }

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [tournament]);

  const p1Age = useMemo(() => {
    if (!tournament?.age_cutoff_date || !p1Dob) return 0;
    return calculateAgeOnCutoff(p1Dob, tournament.age_cutoff_date);
  }, [p1Dob, tournament]);

  const filteredCategories = useMemo(() => {
    if (!tournament?.categories) return [];
    return tournament.categories.filter((cat) => {
      if (activeTab === 'MS') return cat.event_type === 'SINGLES' && cat.gender_rule === 'MALE';
      if (activeTab === 'WS') return cat.event_type === 'SINGLES' && cat.gender_rule === 'FEMALE';
      if (activeTab === 'MD') return cat.event_type === 'DOUBLES' && cat.gender_rule === 'MALE';
      if (activeTab === 'WD') return cat.event_type === 'DOUBLES' && cat.gender_rule === 'FEMALE';
      if (activeTab === 'XD') return cat.event_type === 'MIXED_DOUBLES' || cat.gender_rule === 'MIXED';
      return true;
    });
  }, [tournament, activeTab]);

  const selectedCounts = useMemo(() => {
    let nonMixed = 0;
    let mixed = 0;
    let totalFee = 0;

    Object.values(selectedCats).forEach(({ category }) => {
      const isMixed =
        category.event_type === 'MIXED_DOUBLES' ||
        category.gender_rule === 'MIXED' ||
        category.code.startsWith('XD');
      if (isMixed) mixed++;
      else nonMixed++;
      totalFee += Number(category.entry_fee);
    });

    return { nonMixed, mixed, totalFee };
  }, [selectedCats]);

  const checkPlayerEligibility = (cat: Category) => {
    if (cat.event_type === 'SINGLES' && cat.gender_rule !== p1Gender) {
      return { eligible: false, reason: `Requires ${cat.gender_rule.toLowerCase()} player` };
    }
    const minAge = cat.min_individual_age ?? 0;
    const maxAge = cat.max_individual_age ?? null;
    if (minAge > 0 && p1Age < minAge) {
      return {
        eligible: false,
        reason: `Min ${minAge}+ (your age: ${p1Age})`,
      };
    }
    if (maxAge !== null && p1Age > maxAge) {
      return {
        eligible: false,
        reason: `Max ${maxAge} yrs (your age: ${p1Age})`,
      };
    }
    return { eligible: true, reason: 'Eligible' };
  };

  const handleToggleCategory = (cat: Category) => {
    setCategoryNotice(null);
    const isSelected = !!selectedCats[cat.id];
    const isMixed =
      cat.event_type === 'MIXED_DOUBLES' || cat.gender_rule === 'MIXED' || cat.code.startsWith('XD');

    if (isSelected) {
      const updated = { ...selectedCats };
      delete updated[cat.id];
      setSelectedCats(updated);
      return;
    }

    if (!isMixed && selectedCounts.nonMixed >= (tournament?.max_non_mixed_events || 3)) {
      setCategoryNotice(
        `You can select at most ${tournament?.max_non_mixed_events || 3} non-mixed categories.`
      );
      return;
    }
    if (isMixed && selectedCounts.mixed >= (tournament?.max_mixed_events || 1)) {
      setCategoryNotice(
        `You can select at most ${tournament?.max_mixed_events || 1} mixed doubles category.`
      );
      return;
    }

    const defaultPartnerGender: 'MALE' | 'FEMALE' =
      cat.gender_rule === 'FEMALE'
        ? 'FEMALE'
        : cat.gender_rule === 'MALE'
        ? 'MALE'
        : p1Gender === 'MALE'
        ? 'FEMALE'
        : 'MALE';

    setSelectedCats({
      ...selectedCats,
      [cat.id]: {
        category: cat,
        partner_confirmed: true,
        player2_name: '',
        player2_email: '',
        player2_phone: '',
        player2_password: '',
        player2_dob: '1984-04-10',
        player2_gender: defaultPartnerGender,
        player2_state: authUser?.state || 'Haryana',
        player2_city: '',
        player2_club_name: '',
      },
    });
  };

  const handleUpdatePartner = (
    catId: string,
    field: keyof DoublesPartnerDraft,
    value: string | boolean
  ) => {
    if (!selectedCats[catId]) return;
    setSelectedCats({
      ...selectedCats,
      [catId]: {
        ...selectedCats[catId],
        [field]: value,
      },
    });
  };

  const handleCopyPartnerFrom = (targetCatId: string, sourceCatId: string) => {
    const source = selectedCats[sourceCatId];
    const target = selectedCats[targetCatId];
    if (!source || !target) return;
    setSelectedCats({
      ...selectedCats,
      [targetCatId]: {
        ...target,
        partner_confirmed: source.partner_confirmed,
        player2_name: source.player2_name,
        player2_email: source.player2_email,
        player2_phone: source.player2_phone,
        player2_password: source.player2_password,
        player2_dob: source.player2_dob,
        player2_gender: source.player2_gender,
        player2_state: source.player2_state,
        player2_city: source.player2_city,
        player2_club_name: source.player2_club_name,
      },
    });
  };

  const resizeReceiptImage = (file: File, maxDimension = 1200, quality = 0.8): Promise<File> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(objectUrl);
              if (!blob) {
                resolve(file);
                return;
              }
              const baseName = file.name.replace(/\.[^/.]+$/, '') || 'receipt';
              resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
            },
            'image/jpeg',
            quality
          );
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not decode selected image.'));
      };
      img.src = objectUrl;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setSubmitError('Upload a JPG, PNG, or WEBP screenshot.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSubmitError('Receipt screenshot must be under 10 MB.');
      return;
    }

    setSubmitError(null);
    try {
      const compressed = await resizeReceiptImage(file, 1200, 0.8);
      if (screenshotPreview && screenshotPreview.startsWith('blob:')) {
        URL.revokeObjectURL(screenshotPreview);
      }
      setScreenshotFile(compressed);
      setScreenshotPreview(URL.createObjectURL(compressed));
    } catch {
      if (screenshotPreview && screenshotPreview.startsWith('blob:')) {
        URL.revokeObjectURL(screenshotPreview);
      }
      setScreenshotFile(file);
      setScreenshotPreview(URL.createObjectURL(file));
    }
  };

  const handleCopyUpi = () => {
    if (!selectedUpi) return;
    navigator.clipboard.writeText(selectedUpi);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!p1Name.trim()) {
      setSubmitError('Enter your full name.');
      return;
    }
    if (!p1Phone.trim() || p1Phone.trim().length < 10) {
      setSubmitError('Enter a valid 10-digit phone number.');
      return;
    }
    if (!p1Dob) {
      setSubmitError('Select your date of birth.');
      return;
    }
    if (Object.keys(selectedCats).length === 0) {
      setSubmitError('Select at least one category.');
      return;
    }

    for (const item of Object.values(selectedCats)) {
      const isDoubles = item.category.event_type !== 'SINGLES';
      if (isDoubles && item.partner_confirmed) {
        if (!item.player2_name.trim()) {
          setSubmitError(`Enter partner name for ${item.category.code}.`);
          return;
        }
        if (!item.player2_email.trim() || !item.player2_email.includes('@')) {
          setSubmitError(`Enter a valid partner email for ${item.category.code}.`);
          return;
        }
        if (!item.player2_phone.trim() || item.player2_phone.trim().length < 6) {
          setSubmitError(`Enter partner phone for ${item.category.code}.`);
          return;
        }
        if (!item.player2_dob) {
          setSubmitError(`Select partner DOB for ${item.category.code}.`);
          return;
        }
        if (!item.player2_state.trim() || !item.player2_city.trim()) {
          setSubmitError(`Enter partner state and city for ${item.category.code}.`);
          return;
        }

        const p2Age = calculateAgeOnCutoff(item.player2_dob, tournament!.age_cutoff_date);
        const catMinAge = item.category.min_individual_age ?? 0;
        const catMaxAge = item.category.max_individual_age ?? null;
        if (catMinAge > 0 && p2Age < catMinAge) {
          setSubmitError(
            `Partner age (${p2Age}) is below ${catMinAge}+ for ${item.category.code}.`
          );
          return;
        }
        if (catMaxAge !== null && p2Age > catMaxAge) {
          setSubmitError(
            `Partner age (${p2Age}) exceeds max ${catMaxAge} yrs for ${item.category.code}.`
          );
          return;
        }
        if (item.category.min_combined_age && p1Age + p2Age < item.category.min_combined_age) {
          setSubmitError(
            `Combined age (${p1Age + p2Age}) is below ${item.category.min_combined_age}+ for ${item.category.code}.`
          );
          return;
        }
      }
    }

    const isPayLater = paymentMode === 'PAY_LATER';
    const cleanUtr = utrNumber.trim();
    if (!isPayLater && (!cleanUtr || cleanUtr.length < 6)) {
      setSubmitError('Enter a valid UPI UTR / reference number.');
      return;
    }

    try {
      setSubmitting(true);
      const categoriesPayload: RegistrationCategoryItem[] = Object.values(selectedCats).map((item) => {
        const isDoubles = item.category.event_type !== 'SINGLES';
        if (!isDoubles) {
          return { category_id: item.category.id, category_code: item.category.code };
        }
        if (!item.partner_confirmed) {
          return {
            category_id: item.category.id,
            category_code: item.category.code,
            partner_confirmed: false,
          };
        }
        return {
          category_id: item.category.id,
          category_code: item.category.code,
          partner_confirmed: true,
          player2_name: item.player2_name.trim(),
          player2_email: item.player2_email.trim(),
          player2_phone: item.player2_phone.trim(),
          player2_password: item.player2_password.trim() || undefined,
          player2_dob: item.player2_dob,
          player2_gender: item.player2_gender,
          player2_state: item.player2_state,
          player2_city: item.player2_city.trim(),
          player2_club_name: item.player2_club_name.trim() || undefined,
        };
      });

      const registrationData = {
        primary_player_name: p1Name.trim(),
        primary_phone: p1Phone.trim(),
        primary_dob: p1Dob,
        primary_city: p1City.trim(),
        primary_gender: p1Gender,
        club_or_pool_group: clubGroup.trim() || undefined,
        pay_later: isPayLater,
        upi_id_used: selectedUpi || undefined,
        utr_number: isPayLater ? undefined : cleanUtr,
        categories: categoriesPayload,
      };

      const formData = new FormData();
      formData.append('data', JSON.stringify(registrationData));
      if (!isPayLater && screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const submissionToken = isPlayer && !useGuestMode && authToken ? authToken : null;
      const res = await submitTournamentRegistration(slug, formData, submissionToken);
      setSuccessResult(res);
    } catch (err: any) {
      console.error('Registration failed:', err);
      setSubmitError(formatFriendlyError(err, 'Registration failed. Review your details and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading tournament..." fullScreen />;
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-4">
        <AlertTriangle className="w-10 h-10 text-amber-400 mb-3" />
        <h1 className="text-xl font-bold mb-1.5">
          {notFoundError ? 'Tournament Not Found' : 'Unable to Load Tournament'}
        </h1>
        <p className="text-slate-400 text-sm max-w-md text-center mb-5">
          {error || 'No tournament exists at this URL.'}
        </p>
        <div className="flex items-center gap-3">
          {!notFoundError && (
            <button
              type="button"
              onClick={() => setReloadSeq((s) => s + 1)}
              className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold transition"
            >
              Retry
            </button>
          )}
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold transition"
          >
            Back to Tournaments
          </Link>
        </div>
      </div>
    );
  }

  const mapsUrl =
    tournament.google_maps_url ||
    (tournament.latitude && tournament.longitude
      ? `https://www.google.com/maps/search/?api=1&query=${tournament.latitude},${tournament.longitude}`
      : tournament.venue
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          tournament.venue_name
            ? `${tournament.venue_name}, ${tournament.venue_address || tournament.city || ''}`
            : tournament.venue
        )}`
      : null);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Clean Tournament Header */}
      <section className="border-b border-slate-800/80 bg-slate-900/50 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              All Tournaments
            </Link>
            <div className="flex items-center gap-2">
              <TournamentStatusBadge status={tournament.status} />
              <Link
                href={tournament.league_mode === 'POOL_TEAMS' ? `/t/${slug}/league` : `/t/${slug}/draws`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-900 border border-slate-700 hover:border-emerald-500/50 text-slate-200 transition"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                {tournament.league_mode === 'POOL_TEAMS' ? 'League Board' : 'Live Draws'}
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                {tournament.title}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <div className="text-slate-400 font-semibold">Dates</div>
                    <div className="text-sm font-bold text-white">
                      {formatDate(tournament.start_date)} – {formatDate(tournament.end_date)}
                    </div>
                    <div className="text-slate-400">
                      Age Cutoff: <strong className="text-slate-200">{formatDate(tournament.age_cutoff_date)}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-slate-400 font-semibold">Venue</span>
                      {tournament.city && (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[10px] font-semibold">
                          {tournament.city}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white leading-snug">
                      {tournament.venue_name || tournament.venue}
                    </div>
                    {tournament.venue_address && tournament.venue_address !== tournament.venue_name && (
                      <div className="text-slate-400 truncate">{tournament.venue_address}</div>
                    )}
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 pt-1 text-emerald-400 hover:underline font-semibold"
                      >
                        <Compass className="w-3 h-3" />
                        Open in Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Summary & Actions Card */}
            <div className="lg:col-span-4 p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
              {tournament.registration_deadline && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    Registration Closes In
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Days', value: timeLeft.days },
                      { label: 'Hrs', value: timeLeft.hours },
                      { label: 'Min', value: timeLeft.minutes },
                      { label: 'Sec', value: timeLeft.seconds },
                    ].map((item) => (
                      <div key={item.label} className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="block text-lg font-extrabold text-white">{item.value}</span>
                        <span className="block text-[10px] text-slate-400">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-400 space-y-1 pt-1 border-t border-slate-800/80">
                <div className="flex justify-between">
                  <span>Categories</span>
                  <strong className="text-white">{tournament.categories?.length || 0}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Entry Limit</span>
                  <strong className="text-white">
                    {tournament.max_non_mixed_events} Non-Mixed + {tournament.max_mixed_events} Mixed
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                <a
                  href="#registration-flow"
                  className="min-h-[44px] w-full flex items-center justify-center py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition"
                >
                  Register Now
                </a>
                <Link
                  href={`/t/${slug}/draws`}
                  className="min-h-[44px] w-full flex items-center justify-center py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs transition"
                >
                  View Draws &amp; Schedule
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Registration Flow */}
      <section id="registration-flow" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-6">
              {/* Step 1: Player Details */}
              <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white">1. Player Details</h2>
                    <p className="text-xs text-slate-400">
                      Age checked on {tournament.age_cutoff_date}
                    </p>
                  </div>
                  {p1Age > 0 && (
                    <StatusBadge tone="emerald" label={`Age: ${p1Age} yrs`} />
                  )}
                </div>

                {isPlayer && authUser && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-400 shrink-0" />
                      {useGuestMode ? (
                        <span>Registering as guest</span>
                      ) : (
                        <span>
                          Signed in as <strong>{authUser.full_name}</strong> (auto-filled)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!useGuestMode) {
                          setUseGuestMode(true);
                          setP1Name('');
                          setP1Phone('');
                          setP1Dob('1988-06-15');
                          setP1City('Gurgaon');
                          setP1Gender('MALE');
                          setClubGroup('');
                        } else {
                          setUseGuestMode(false);
                          if (authUser) {
                            if (authUser.full_name) setP1Name(authUser.full_name);
                            if (authUser.phone) setP1Phone(authUser.phone);
                            if (authUser.dob) setP1Dob(authUser.dob);
                            if (authUser.city) setP1City(authUser.city);
                            if (authUser.gender === 'MALE' || authUser.gender === 'FEMALE') {
                              setP1Gender(authUser.gender);
                            }
                            setClubGroup(authUser.club_name || '');
                          }
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-semibold hover:text-white transition"
                    >
                      {useGuestMode ? 'Use My Profile' : 'Register as Guest'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Vikram Sharma"
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Phone (10 Digits) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="9876543210"
                      value={p1Phone}
                      onChange={(e) => setP1Phone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Date of Birth *
                    </label>
                    <input
                      type="date"
                      required
                      value={p1Dob}
                      onChange={(e) => setP1Dob(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Gender *</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setP1Gender('MALE')}
                        className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                          p1Gender === 'MALE'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        Male
                      </button>
                      <button
                        type="button"
                        onClick={() => setP1Gender('FEMALE')}
                        className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                          p1Gender === 'FEMALE'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        Female
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">City *</label>
                    <input
                      type="text"
                      required
                      placeholder="Gurgaon"
                      value={p1City}
                      onChange={(e) => setP1City(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Club / Academy (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Surjit Academy"
                      value={clubGroup}
                      onChange={(e) => setClubGroup(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Step 2: Select Categories */}
              <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>2. Select Categories</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                        {selectedCounts.nonMixed}/{tournament.max_non_mixed_events} Non-Mixed •{' '}
                        {selectedCounts.mixed}/{tournament.max_mixed_events} Mixed
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      Eligibility updates automatically from your DOB and gender.
                    </p>
                  </div>
                </div>

                {/* Scrollable Tabs */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {([
                    { id: 'ALL', label: `All (${tournament.categories?.length || 0})` },
                    { id: 'MS', label: "Men's Singles" },
                    { id: 'WS', label: "Women's Singles" },
                    { id: 'MD', label: "Men's Doubles" },
                    { id: 'WD', label: "Women's Doubles" },
                    { id: 'XD', label: 'Mixed Doubles' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                        activeTab === tab.id
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {categoryNotice && (
                  <InlineAlert variant="warning" onDismiss={() => setCategoryNotice(null)}>
                    {categoryNotice}
                  </InlineAlert>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredCategories.map((cat) => {
                    const isSelected = !!selectedCats[cat.id];
                    const { eligible, reason } = checkPlayerEligibility(cat);

                    return (
                      <div
                        key={cat.id}
                        onClick={() => eligible && handleToggleCategory(cat)}
                        className={`p-3.5 rounded-xl border transition cursor-pointer ${
                          !eligible
                            ? 'opacity-45 bg-slate-950/40 border-slate-900 cursor-not-allowed'
                            : isSelected
                            ? 'bg-emerald-500/10 border-emerald-500'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-white">{cat.code}</span>
                              {(cat.min_individual_age ?? 0) === 0 && cat.max_individual_age == null && !cat.min_combined_age && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                                  Open
                                </span>
                              )}
                              {cat.max_individual_age != null && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                  Max {cat.max_individual_age}y
                                </span>
                              )}
                              {cat.min_combined_age && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                  Combined {cat.min_combined_age}+
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-300 mt-0.5 line-clamp-1">{cat.name}</div>
                          </div>

                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition ${
                              isSelected
                                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                : 'border-slate-700 bg-slate-900'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-slate-800/70 flex items-center justify-between text-xs">
                          <span className="text-slate-400">
                            {cat.entry_count || 0}/{cat.draw_size} entries
                          </span>
                          <span className="font-bold text-emerald-400">
                            {formatCurrency(cat.entry_fee)}
                          </span>
                        </div>

                        {!eligible && (
                          <div className="mt-1.5 text-[11px] text-rose-400 font-medium">{reason}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Doubles Partner Details */}
              {Object.values(selectedCats).some((c) => c.category.event_type !== 'SINGLES') && (
                <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
                  <div className="border-b border-slate-800 pb-3">
                    <h2 className="text-base sm:text-lg font-bold text-white">3. Doubles Partners</h2>
                    <p className="text-xs text-slate-400">
                      Add partner details per category or hold your spot to confirm later.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {(() => {
                      const doublesItems = Object.values(selectedCats).filter(
                        (i) => i.category.event_type !== 'SINGLES'
                      );
                      return doublesItems.map((item, idx) => {
                        const prevItem = idx > 0 ? doublesItems[idx - 1] : null;
                        return (
                          <DoublesPartnerCard
                            key={item.category.id}
                            item={item}
                            primaryPlayerName={p1Name}
                            primaryPlayerAge={p1Age}
                            ageCutoffDate={tournament.age_cutoff_date}
                            previousCategoryLabel={prevItem ? prevItem.category.code : undefined}
                            onCopyFromPrevious={
                              prevItem
                                ? () => handleCopyPartnerFrom(item.category.id, prevItem.category.id)
                                : undefined
                            }
                            onChange={(field, value) => handleUpdatePartner(item.category.id, field, value)}
                          />
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Checkout Sidebar */}
            <aside id="checkout-panel" className="lg:col-span-4 lg:sticky lg:top-20 space-y-5 scroll-mt-20">
              <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    Checkout
                  </h3>
                  <StatusBadge tone="emerald" label={`${Object.keys(selectedCats).length} Selected`} />
                </div>

                {Object.keys(selectedCats).length === 0 ? (
                  <div className="p-5 text-center border border-dashed border-slate-800 rounded-xl text-slate-400 text-xs">
                    Select one or more categories to calculate your fee and UPI QR.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {Object.values(selectedCats).map(({ category }) => (
                      <div
                        key={category.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-white">{category.code}</div>
                          <div className="text-[11px] text-slate-400 truncate">{category.name}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-semibold text-slate-200">
                            {formatCurrency(category.entry_fee)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${category.code}`}
                            onClick={() => handleToggleCategory(category)}
                            className="text-slate-400 hover:text-rose-400 transition"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 pt-2 border-t border-slate-800 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatCurrency(selectedCounts.totalFee)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>Platform Fee</span>
                    <span>₹0</span>
                  </div>
                  <div className="flex justify-between text-base font-extrabold text-white pt-2 border-t border-slate-800">
                    <span>Total</span>
                    <span className="text-emerald-400">{formatCurrency(selectedCounts.totalFee)}</span>
                  </div>
                </div>

                {/* Pay Now vs Pay Later Toggle */}
                <div
                  role="tablist"
                  aria-label="Payment option"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paymentMode === 'PAY_NOW'}
                    onClick={() => setPaymentMode('PAY_NOW')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold transition ${
                      paymentMode === 'PAY_NOW'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Pay Now (UPI)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paymentMode === 'PAY_LATER'}
                    onClick={() => setPaymentMode('PAY_LATER')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold transition ${
                      paymentMode === 'PAY_LATER'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Pay Later (Reserve Spot)
                  </button>
                </div>

                {paymentMode === 'PAY_LATER' ? (
                  <InlineAlert variant="warning" title="Spot Reserved — Pay Anytime">
                    Your spot will be reserved with pending dues (
                    <strong>{formatCurrency(selectedCounts.totalFee)}</strong>). You can pay via
                    UPI QR or link anytime from your{' '}
                    <Link href="/player/dashboard" className="underline font-bold">
                      Player Dashboard
                    </Link>
                    .
                  </InlineAlert>
                ) : (
                  <>
                    {selectedCounts.totalFee > 0 && (
                      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                        <div className="text-center">
                          <div className="text-xs font-bold text-white">Pay via UPI</div>
                          <p className="text-[11px] text-slate-400">Scan QR or open your UPI app</p>
                        </div>

                        <div className="flex justify-center">
                          <div className="p-2.5 bg-white rounded-xl inline-block">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                                `upi://pay?pa=${selectedUpi}&pn=${encodeURIComponent(
                                  tournament.title.slice(0, 30)
                                )}&am=${selectedCounts.totalFee}&cu=INR&tn=Reg+${p1Name.slice(0, 10)}`
                              )}`}
                              alt="UPI QR Code"
                              className="w-36 h-36"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>Organizer UPI ID</span>
                            <button
                              type="button"
                              onClick={handleCopyUpi}
                              className="text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1"
                            >
                              {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              {copiedUpi ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <select
                            value={selectedUpi}
                            onChange={(e) => setSelectedUpi(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono"
                          >
                            {(tournament.upi_ids || []).map((id) => (
                              <option key={id} value={id}>
                                {id}
                              </option>
                            ))}
                          </select>
                        </div>

                        <a
                          href={`upi://pay?pa=${selectedUpi}&pn=${encodeURIComponent(
                            tournament.title.slice(0, 30)
                          )}&am=${selectedCounts.totalFee}&cu=INR&tn=Tournament+Registration`}
                          className="min-h-[44px] flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition"
                        >
                          <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                          Open UPI App
                        </a>
                      </div>
                    )}

                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          UTR / Reference Number *
                        </label>
                        <input
                          type="text"
                          required={paymentMode === 'PAY_NOW'}
                          placeholder="432109876543"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono text-sm uppercase placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Payment Screenshot *
                        </label>
                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleFileChange}
                          className="hidden"
                        />

                        {screenshotPreview ? (
                          <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                            <img
                              src={screenshotPreview}
                              alt="Screenshot"
                              className="w-11 h-11 object-cover rounded-lg"
                            />
                            <div className="text-xs truncate flex-1">
                              <div className="font-semibold text-white truncate">
                                {screenshotFile?.name || 'receipt.jpg'}
                              </div>
                              <div className="text-[11px] text-emerald-400">
                                Ready
                                {screenshotFile ? ` (${Math.max(1, Math.round(screenshotFile.size / 1024))} KB)` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove screenshot"
                              onClick={() => {
                                if (screenshotPreview && screenshotPreview.startsWith('blob:')) {
                                  URL.revokeObjectURL(screenshotPreview);
                                }
                                setScreenshotFile(null);
                                setScreenshotPreview(null);
                              }}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-rose-400"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full min-h-[44px] py-2.5 px-4 border border-dashed border-slate-700 hover:border-emerald-500/50 rounded-xl bg-slate-950 text-xs text-slate-300 flex items-center justify-center gap-2 transition"
                          >
                            <Upload className="w-4 h-4 text-emerald-400" />
                            Upload Screenshot (PNG/JPG)
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {submitError && <InlineAlert variant="error">{submitError}</InlineAlert>}

                <button
                  type="submit"
                  disabled={submitting || Object.keys(selectedCats).length === 0}
                  className={`w-full min-h-[48px] py-3 px-4 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm transition ${
                    paymentMode === 'PAY_LATER'
                      ? 'bg-amber-400 hover:bg-amber-300'
                      : 'bg-emerald-500 hover:bg-emerald-400'
                  }`}
                >
                  {submitting
                    ? 'Submitting...'
                    : paymentMode === 'PAY_LATER'
                    ? `Reserve Spot — Pay Later (${formatCurrency(selectedCounts.totalFee)})`
                    : `Complete Registration (${formatCurrency(selectedCounts.totalFee)})`}
                </button>
              </div>
            </aside>
          </div>
        </form>
      </section>

      {/* Concise FAQ Section */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10 border-t border-slate-800/80 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-emerald-400" />
          Common Questions
        </h2>
        <div className="space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-3.5 text-left flex items-center justify-between text-xs sm:text-sm font-semibold text-white hover:text-emerald-400 transition"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-3.5 pb-3.5 text-xs text-slate-400 leading-relaxed">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {passCopiedToast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{passCopiedToast}</span>
        </div>
      )}

      {/* Entry Pass Modal */}
      {successResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-lg my-6 space-y-4">
            <div className="printable-pass p-6 rounded-2xl bg-slate-900 border border-emerald-500/40 shadow-2xl space-y-5">
              <div className="flex items-start justify-between border-b border-slate-800 pb-4 gap-3">
                <div>
                  <div className="text-xs font-bold uppercase text-emerald-400">Registration Pass</div>
                  <h2 className="text-lg font-bold text-white mt-0.5">
                    {tournament?.title || 'Badminton Championship'}
                  </h2>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    {tournament?.venue}
                  </p>
                </div>
                <StatusBadge
                  tone="amber"
                  label={successResult.pay_later ? 'Payment Pending (Pay Later)' : 'Under Review'}
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="text-slate-400">Reference ID</div>
                  <div className="text-lg font-extrabold font-mono text-emerald-400">
                    {successResult.registration_ref}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-slate-400">
                    {successResult.pay_later ? 'Payment' : 'UTR'}
                  </div>
                  <div className="font-mono font-bold text-white">
                    {successResult.pay_later ? 'Pay Later' : successResult.utr_number}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">Player</div>
                  <div className="font-semibold text-white truncate mt-0.5">
                    {successResult.primary_player_name}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">Phone</div>
                  <div className="font-mono font-semibold text-slate-200 truncate mt-0.5">
                    {successResult.primary_phone}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[11px]">City</div>
                  <div className="font-semibold text-slate-200 truncate mt-0.5">
                    {p1City || '—'}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between font-semibold text-slate-400">
                  <span>Events ({successResult.registered_categories.length})</span>
                  <span>Fee</span>
                </div>
                <div className="divide-y divide-slate-800/60">
                  {successResult.registered_categories.map((c, i) => (
                    <div key={c.category_id || i} className="flex justify-between items-center py-1.5">
                      <div>
                        <span className="font-bold text-emerald-400 font-mono mr-1.5">
                          {c.category_code}
                        </span>
                        <span className="text-white">{c.category_name}</span>
                        {c.player2_name && (
                          <div className="text-[11px] text-slate-400">Partner: {c.player2_name}</div>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-slate-200">
                        {formatCurrency(c.entry_fee)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-800 flex justify-between font-bold text-sm text-white">
                  <span>{successResult.pay_later ? 'Pending Dues' : 'Total Paid'}</span>
                  <span className="text-emerald-400 font-mono">
                    {formatCurrency(successResult.expected_amount)}
                  </span>
                </div>
              </div>

              {successResult.pay_later ? (
                <InlineAlert variant="warning">
                  Spot reserved! Complete your UPI payment anytime from your{' '}
                  <Link href="/player/dashboard" className="underline font-bold">
                    Player Dashboard
                  </Link>
                  .
                </InlineAlert>
              ) : (
                <InlineAlert variant="info">
                  Present this digital or printed pass at the venue desk on match day.
                </InlineAlert>
              )}
            </div>

            <div className="no-print space-y-2">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full py-3 px-4 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 fill-slate-950" />
                <span>Share on WhatsApp</span>
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyInviteText}
                  className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handlePrintPass}
                  className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSuccessResult(null);
                    router.push(`/tournaments/${slug}/draws`);
                  }}
                  className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Draws
                </button>
              </div>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setSuccessResult(null)}
                  className="text-xs text-slate-400 hover:text-white transition"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {Object.keys(selectedCats).length > 0 && !successResult && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-4 py-3 flex items-center justify-between gap-3 print:hidden">
          <div className="min-w-0">
            <div className="text-xs text-slate-400">
              {Object.keys(selectedCats).length}{' '}
              {Object.keys(selectedCats).length === 1 ? 'category' : 'categories'} selected
            </div>
            <div className="text-base font-extrabold text-emerald-400">
              {formatCurrency(selectedCounts.totalFee)}
            </div>
          </div>
          <a
            href="#checkout-panel"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center shrink-0"
          >
            Go to Payment
          </a>
        </div>
      )}
    </div>
  );
}
