'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Trophy,
  Calendar,
  MapPin,
  Clock,
  Shield,
  CreditCard,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  X,
  ChevronRight,
  Info,
  Users,
  User,
  Sparkles,
  Flame,
  Check,
  Upload,
  ChevronDown,
  ChevronUp,
  FileCheck,
  ExternalLink,
  Smartphone,
  Layers,
  Copy,
  HelpCircle,
  Tag,
  Share2,
  Printer,
  Download,
  MessageCircle,
  Compass
} from 'lucide-react';
import {
  fetchTournamentBySlug,
  fetchPlayerMe,
  submitTournamentRegistration,
  calculateAgeOnCutoff,
  Tournament,
  Category,
  RegistrationCategoryItem,
  RegistrationSuccessResponse
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import DoublesPartnerCard, { DoublesPartnerDraft } from '@/components/DoublesPartnerCard';
import { formatDate, formatCurrency } from '@/lib/utils';

// FAQs Data
const FAQ_ITEMS = [
  {
    q: 'How is the age cutoff calculated for veteran categories?',
    a: 'Your age is calculated as of 31st December 2026. For example, if you were born in 1991, you turn 35 during 2026 and are fully eligible for 35+ categories.',
  },
  {
    q: 'How many categories can a single player register for?',
    a: 'Each player can register for a maximum of 3 Non-Mixed categories (Singles + Doubles) and a maximum of 1 Mixed Doubles category across the tournament.',
  },
  {
    q: 'What is the minimum age rule for Combined Doubles (e.g., MD80+, MD90+)?',
    a: 'In combined doubles, the sum of both partners ages must meet or exceed the category number (e.g., 80 years), AND each individual partner must be at least 35 years old.',
  },
  {
    q: 'What tournament shuttles and facilities are provided?',
    a: 'Official Yonex AS-2 tournament feather shuttles will be used across all 12 wooden courts. Players receive complimentary lunch and energy drinks.',
  },
  {
    q: 'Is there any platform or gateway fee on UPI checkout?',
    a: 'No! There is 0% platform fee. You make a direct zero-fee payment directly to the organizers verified UPI IDs.',
  },
];

export default function TournamentStorefrontPage() {
  const params = useParams();
  const router = useRouter();
  const rawSlug = params?.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : (rawSlug || '');
  const { user: authUser, token: authToken, isPlayer, updateAuthUser } = useAuth();
  const [useGuestMode, setUseGuestMode] = useState(false);

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);

  // Countdown timer state
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // Open FAQ accordion index
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Active Category Tab
  const [activeTab, setActiveTab] = useState<'ALL' | 'MS' | 'WS' | 'MD' | 'WD' | 'XD'>('ALL');

  // Step 1: Primary Player Details
  const [p1Name, setP1Name] = useState('');
  const [p1Phone, setP1Phone] = useState('');
  const [p1Dob, setP1Dob] = useState('1988-06-15');
  const [p1City, setP1City] = useState('Gurgaon');
  const [p1Gender, setP1Gender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [clubGroup, setClubGroup] = useState('');

  // Selected Categories map: categoryId -> independent per-category partner draft
  const [selectedCats, setSelectedCats] = useState<Record<string, DoublesPartnerDraft>>({});

  // Step 3: Payment details
  const [selectedUpi, setSelectedUpi] = useState<string>('');
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<RegistrationSuccessResponse | null>(null);
  const [passCopiedToast, setPassCopiedToast] = useState<string | null>(null);

  const handleShareWhatsApp = () => {
    if (!successResult) return;
    const catList = successResult.registered_categories.map((c) => c.category_code).join(', ');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareText = `🏸 I just registered for the *${tournament?.title || 'Badminton Championship'}*!\n\n📋 Categories: ${catList}\n📍 Venue: ${tournament?.venue || 'Badminton Arena'}\n📅 Cutoff Date: ${tournament?.age_cutoff_date}\n\nJoin me on court & register your team now:\n👉 ${origin}/t/${slug}`;
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(url, '_blank');
  };

  const handleCopyInviteText = () => {
    if (!successResult) return;
    const catList = successResult.registered_categories.map((c) => c.category_code).join(', ');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareText = `🏸 I just registered for the *${tournament?.title || 'Badminton Championship'}*!\n\n📋 Categories: ${catList}\n📍 Venue: ${tournament?.venue || 'Badminton Arena'}\n📅 Cutoff Date: ${tournament?.age_cutoff_date}\n\nJoin me on court & register your team now:\n👉 ${origin}/t/${slug}`;
    navigator.clipboard.writeText(shareText);
    setPassCopiedToast('✓ WhatsApp invite message copied to clipboard!');
    setTimeout(() => setPassCopiedToast(null), 3000);
  };

  const handlePrintPass = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasPrefilledRef = useRef(false);

  // 1. Fetch tournament details immediately once slug is defined (independent of player auth)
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
        setError(err.message || 'Could not load tournament details.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadSeq]);

  // 1b. Pre-fill Step 1 fields once per mount when a player token is present (no object/function deps)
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
        // Player profile prefill failures must never block the tournament storefront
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

  // 2. Countdown Timer
  useEffect(() => {
    const deadline = tournament?.registration_deadline;
    if (!deadline) return;

    function updateCountdown() {
      const target = new Date(deadline as string).getTime();
      const now = new Date().getTime();
      const diff = Math.max(0, target - now);

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    }

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [tournament]);

  // Player 1 Age calculated against age_cutoff_date
  const p1Age = useMemo(() => {
    if (!tournament?.age_cutoff_date || !p1Dob) return 0;
    return calculateAgeOnCutoff(p1Dob, tournament.age_cutoff_date);
  }, [p1Dob, tournament]);

  // Filter Categories by Tab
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

  // Counts of selected non-mixed and mixed categories
  const selectedCounts = useMemo(() => {
    let nonMixed = 0;
    let mixed = 0;
    let totalFee = 0;

    Object.values(selectedCats).forEach(({ category }) => {
      const isMixed =
        category.event_type === 'MIXED_DOUBLES' ||
        category.gender_rule === 'MIXED' ||
        category.code.startsWith('XD');
      if (isMixed) {
        mixed++;
      } else {
        nonMixed++;
      }
      totalFee += Number(category.entry_fee);
    });

    return { nonMixed, mixed, totalFee };
  }, [selectedCats]);

  // Check if player is eligible for a specific category
  const checkPlayerEligibility = (cat: Category) => {
    // Gender check
    if (cat.event_type === 'SINGLES') {
      if (cat.gender_rule !== p1Gender) {
        return { eligible: false, reason: `Requires ${cat.gender_rule.toLowerCase()} player` };
      }
    }
    // Age check
    if (p1Age < cat.min_individual_age) {
      return {
        eligible: false,
        reason: `Min Age ${cat.min_individual_age}+ (Your age on cutoff: ${p1Age})`,
      };
    }
    return { eligible: true, reason: 'Eligible' };
  };

  // Toggle Category selection
  const handleToggleCategory = (cat: Category) => {
    const isSelected = !!selectedCats[cat.id];
    const isMixed =
      cat.event_type === 'MIXED_DOUBLES' || cat.gender_rule === 'MIXED' || cat.code.startsWith('XD');

    if (isSelected) {
      const updated = { ...selectedCats };
      delete updated[cat.id];
      setSelectedCats(updated);
      return;
    }

    // Check limits
    if (!isMixed && selectedCounts.nonMixed >= (tournament?.max_non_mixed_events || 3)) {
      alert(`Limit reached: Maximum ${tournament?.max_non_mixed_events || 3} Non-Mixed categories allowed.`);
      return;
    }
    if (isMixed && selectedCounts.mixed >= (tournament?.max_mixed_events || 1)) {
      alert(`Limit reached: Maximum ${tournament?.max_mixed_events || 1} Mixed Doubles category allowed.`);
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

    // Add category with independent per-category partner state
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

  // Update specific partner details for a doubles category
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

  // Copy confirmed partner fields from another selected doubles category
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

  // Client-side Canvas Resize & JPEG Compression (max 1200px, quality 0.8)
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
        reject(new Error('Could not decode selected image file.'));
      };
      img.src = objectUrl;
    });
  };

  // Handle screenshot file upload with instant client-side resizing
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setSubmitError('Please upload a JPG, PNG, or WEBP payment screenshot.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSubmitError('Payment screenshot exceeds the 10 MB limit.');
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

  // Copy UPI ID helper
  const handleCopyUpi = () => {
    if (!selectedUpi) return;
    navigator.clipboard.writeText(selectedUpi);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  // Validate and submit registration
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Form validations
    if (!p1Name.trim()) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!p1Phone.trim() || p1Phone.trim().length < 10) {
      setSubmitError('Please enter a valid 10-digit phone number.');
      return;
    }
    if (!p1Dob) {
      setSubmitError('Please select your Date of Birth.');
      return;
    }
    if (Object.keys(selectedCats).length === 0) {
      setSubmitError('Please select at least one tournament category to register.');
      return;
    }

    // Validate doubles partner info per category
    for (const item of Object.values(selectedCats)) {
      const isDoubles = item.category.event_type !== 'SINGLES';
      if (isDoubles && item.partner_confirmed) {
        if (!item.player2_name.trim()) {
          setSubmitError(`Partner full name is required for ${item.category.name} (${item.category.code}).`);
          return;
        }
        if (!item.player2_email.trim() || !item.player2_email.includes('@')) {
          setSubmitError(`Valid partner email is required for ${item.category.name} (${item.category.code}).`);
          return;
        }
        if (!item.player2_phone.trim() || item.player2_phone.trim().length < 6) {
          setSubmitError(`Valid partner phone is required for ${item.category.name} (${item.category.code}).`);
          return;
        }
        if (!item.player2_dob) {
          setSubmitError(`Partner Date of Birth is required for ${item.category.name} (${item.category.code}).`);
          return;
        }
        if (!item.player2_state.trim() || !item.player2_city.trim()) {
          setSubmitError(`Partner State and City are required for ${item.category.name} (${item.category.code}).`);
          return;
        }

        const p2Age = calculateAgeOnCutoff(item.player2_dob, tournament!.age_cutoff_date);
        if (p2Age < item.category.min_individual_age) {
          setSubmitError(
            `Partner age (${p2Age}) is below minimum ${item.category.min_individual_age}+ for ${item.category.name}`
          );
          return;
        }
        if (item.category.min_combined_age && p1Age + p2Age < item.category.min_combined_age) {
          setSubmitError(
            `Combined age (${p1Age} + ${p2Age} = ${p1Age + p2Age}) is below required ${item.category.min_combined_age}+ for ${item.category.name}`
          );
          return;
        }
      }
    }

    // UTR validation
    const cleanUtr = utrNumber.trim();
    if (!cleanUtr || cleanUtr.length < 6) {
      setSubmitError('Please enter a valid 12-digit UPI UTR / Reference number from your payment app.');
      return;
    }

    try {
      setSubmitting(true);

      // Build categories payload with independent per-category partner fields
      const categoriesPayload: RegistrationCategoryItem[] = Object.values(selectedCats).map((item) => {
        const isDoubles = item.category.event_type !== 'SINGLES';
        if (!isDoubles) {
          return {
            category_id: item.category.id,
            category_code: item.category.code,
          };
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
        upi_id_used: selectedUpi,
        utr_number: cleanUtr,
        categories: categoriesPayload,
      };

      const formData = new FormData();
      formData.append('data', JSON.stringify(registrationData));
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const submissionToken = isPlayer && !useGuestMode && authToken ? authToken : null;
      const res = await submitTournamentRegistration(slug, formData, submissionToken);
      setSuccessResult(res);
    } catch (err: any) {
      console.error('Registration failed:', err);
      setSubmitError(err.message || 'Registration failed. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin" />
          <div className="absolute inset-2 flex items-center justify-center">
            <Trophy className="w-6 h-6 text-emerald-400 animate-pulse" />
          </div>
        </div>
        <p className="text-slate-400 text-sm font-medium tracking-wide">Loading Tournament Storefront...</p>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-4">
        <AlertTriangle className="w-12 h-12 text-amber-400 mb-3" />
        <h1 className="text-xl font-bold mb-2">
          {notFoundError ? 'Tournament Not Found' : 'Unable to Load Tournament'}
        </h1>
        <p className="text-slate-400 text-sm max-w-md text-center mb-6">
          {error || 'No tournament exists at this URL.'}
        </p>
        <div className="flex items-center gap-3">
          {!notFoundError && (
            <button
              type="button"
              onClick={() => setReloadSeq((s) => s + 1)}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-sm font-semibold transition"
            >
              Retry
            </button>
          )}
          <Link
            href="/"
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-sm font-semibold transition"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500 selection:text-black">
      {/* ------------------------------------------------------------------- */}
      {/* 1. HIGH-IMPACT HERO SECTION                                         */}
      {/* ------------------------------------------------------------------- */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 pt-10 pb-16">
        {/* Glow ambient background elements */}
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-20 -right-20 w-[400px] h-[300px] bg-amber-500/10 rounded-full blur-[100px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Top navigation breadcrumb */}
          <div className="flex items-center justify-between mb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-emerald-400 transition"
            >
              <ArrowLeft className="w-4 h-4" /> All Tournaments
            </Link>
            <div className="flex items-center gap-3">
              <Link
                href={`/t/${slug}/draws`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-900 border border-slate-700 hover:border-emerald-500/50 text-slate-300 hover:text-white transition"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Live Draws
              </Link>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Registrations Live
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
                <Shield className="w-3.5 h-3.5 text-emerald-400" /> BWF Rules
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Title & Metadata */}
            <div className="lg:col-span-8 space-y-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-bold tracking-wide uppercase">
                  <Flame className="w-3.5 h-3.5 fill-amber-400" />{' '}
                  {tournament.status === 'DRAWS_LIVE'
                    ? 'Draws Live'
                    : tournament.status === 'COMPLETED'
                    ? 'Concluded'
                    : 'Registration Open'}{' '}
                  • {tournament.categories?.length || 0} Categories
                </div>
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
                  {tournament.title}
                </h1>
                <p className="text-slate-400 text-base sm:text-lg max-w-2xl">
                  {tournament.city ? `${tournament.city} Championship • ` : ''}
                  {tournament.categories?.length || 0} categories across Singles, Doubles, and Mixed Doubles with age cutoff validation and zero-fee direct UPI registration.
                </p>
              </div>

              {/* Tournament Badges */}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <strong>Shuttles:</strong> Yonex AS-2 Feather
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <strong>Courts:</strong> 12 Wooden Courts
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <strong>Hospitality:</strong> Lunch & Enerzal Included
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                  <Tag className="w-3.5 h-3.5 text-emerald-400" />
                  <strong>Fee:</strong> ₹1,500 Singles • ₹3,000 Doubles
                </div>
              </div>

              {/* Date & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                  <Calendar className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs uppercase font-semibold text-slate-400">Championship Dates</div>
                    <div className="text-sm font-bold text-white">
                      {formatDate(tournament.start_date)} — {formatDate(tournament.end_date)}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                  <MapPin className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-xs uppercase font-semibold text-slate-400">Tournament Venue</span>
                      {tournament.city && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                          {tournament.city}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white leading-snug">
                      {tournament.venue_name || tournament.venue}
                    </div>
                    {tournament.venue_address && tournament.venue_address !== tournament.venue_name && (
                      <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        {tournament.venue_address}
                      </div>
                    )}
                    {(tournament.google_maps_url || (tournament.latitude && tournament.longitude) || tournament.venue) && (
                      <a
                        href={
                          tournament.google_maps_url ||
                          (tournament.latitude && tournament.longitude
                            ? `https://www.google.com/maps/search/?api=1&query=${tournament.latitude},${tournament.longitude}`
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                tournament.venue_name
                                  ? `${tournament.venue_name}, ${tournament.venue_address || tournament.city || ''}`
                                  : tournament.venue
                              )}`)
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors w-fit"
                      >
                        <Compass className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Countdown & Prize Pool Card */}
            <div className="lg:col-span-4">
              <div className="relative p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 shadow-2xl shadow-emerald-950/20">
                <div className="absolute top-0 right-0 translate-x-2 -translate-y-2 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                  0% Convenience Fee
                </div>

                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-400 animate-spin" /> Registration Closes In
                      </span>
                    </div>

                    {/* Timer Digits */}
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="block text-2xl font-black text-white">{timeLeft.days}</span>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Days</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="block text-2xl font-black text-white">{timeLeft.hours}</span>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Hours</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="block text-2xl font-black text-white">{timeLeft.minutes}</span>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Mins</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                        <span className="block text-2xl font-black text-emerald-400">{timeLeft.seconds}</span>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Secs</span>
                      </div>
                    </div>
                  </div>

                  {/* Prize Bracket Callout */}
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Total Cash Prize Pool
                      </div>
                      <div className="text-xl font-black text-white">₹2,50,000+</div>
                    </div>
                    <Trophy className="w-8 h-8 text-amber-400 shrink-0" />
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex justify-between">
                      <span>Age Cutoff Date:</span>
                      <strong className="text-slate-200">{formatDate(tournament.age_cutoff_date)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Category Limit:</span>
                      <strong className="text-slate-200">
                        Max {tournament.max_non_mixed_events} Non-Mixed + {tournament.max_mixed_events} Mixed
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Live Active Draws:</span>
                      <strong className="text-emerald-400">
                        {tournament.categories?.length || 0} Categories Open
                      </strong>
                    </div>
                  </div>

                  <a
                    href="#registration-flow"
                    className="block w-full text-center py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-emerald-500/20 transition transform active:scale-95"
                  >
                    Register Online Now
                  </a>

                  <Link
                    href={`/t/${slug}/draws`}
                    className="block w-full text-center py-2.5 px-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/50 text-slate-300 hover:text-white font-bold text-xs uppercase tracking-wider transition"
                  >
                    🏸 View Tournament Draws & Schedules
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------- */}
      {/* 2. REGISTRATION FLOW & INTERACTIVE CHECKOUT                          */}
      {/* ------------------------------------------------------------------- */}
      <section id="registration-flow" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 8 Cols: Steps 1 & 2 */}
            <div className="lg:col-span-8 space-y-10">
              {/* STEP 1: PRIMARY PLAYER DETAILS */}
              <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-6">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-slate-950 font-black text-sm">
                      1
                    </span>
                    <div>
                      <h2 className="text-lg font-bold text-white">Player Details & Age Verification</h2>
                      <p className="text-xs text-slate-400">
                        Exact age is verified against cutoff date: <strong>{tournament.age_cutoff_date}</strong>
                      </p>
                    </div>
                  </div>

                  {p1Age > 0 && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5" /> Age: {p1Age} Years
                    </div>
                  )}
                </div>

                {isPlayer && authUser && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                      useGuestMode
                        ? 'bg-slate-950/70 border-slate-700 text-slate-300'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-400 shrink-0" />
                      {useGuestMode ? (
                        <span>
                          Registering as <strong>Guest</strong> (signed in as {authUser.full_name})
                        </span>
                      ) : (
                        <span>
                          Logged in as <strong>{authUser.full_name}</strong>
                          {authUser.city || authUser.state
                            ? ` (${[authUser.city, authUser.state].filter(Boolean).join(', ')})`
                            : ''}{' '}
                          — Profile details auto-filled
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
                      className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-emerald-500/50 text-slate-200 font-semibold transition"
                    >
                      {useGuestMode ? 'Use My Player Profile' : 'Switch to Guest Registration'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Name */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Vikram Sharma"
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 transition"
                    />
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      WhatsApp Phone (10 Digits) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="9876543210"
                      value={p1Phone}
                      onChange={(e) => setP1Phone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 transition"
                    />
                  </div>

                  {/* DOB */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Date of Birth * (For 35+ Eligibility)
                    </label>
                    <input
                      type="date"
                      required
                      value={p1Dob}
                      onChange={(e) => setP1Dob(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500 transition"
                    />
                  </div>

                  {/* Gender */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Gender *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setP1Gender('MALE')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          p1Gender === 'MALE'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        Male (MS / MD)
                      </button>
                      <button
                        type="button"
                        onClick={() => setP1Gender('FEMALE')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          p1Gender === 'FEMALE'
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        Female (WS / WD)
                      </button>
                    </div>
                  </div>

                  {/* City */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Gurgaon, Delhi, Noida"
                      value={p1City}
                      onChange={(e) => setP1City(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500 transition"
                    />
                  </div>

                  {/* Club / Academy */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Club / Academy / Pool Group{' '}
                      <span className="text-slate-500 font-normal">(Used to separate teammates in brackets)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Surjit Academy, Gurgaon Smashers"
                      value={clubGroup}
                      onChange={(e) => setClubGroup(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 transition"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 1.5: DYNAMIC CATEGORY UNLOCKING & SELECTION */}
              <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      Select Categories
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                        {selectedCounts.nonMixed} / {tournament.max_non_mixed_events} Non-Mixed •{' '}
                        {selectedCounts.mixed} / {tournament.max_mixed_events} Mixed
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      Categories unlock dynamically based on your age ({p1Age}y) and gender ({p1Gender}).
                    </p>
                  </div>

                  {/* Category Tabs */}
                  <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ALL')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'ALL'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All (37)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('MS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'MS'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Men&apos;s Singles
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('WS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'WS'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Women&apos;s Singles
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('MD')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'MD'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Men&apos;s Doubles
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('WD')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'WD'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Women&apos;s Doubles
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('XD')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeTab === 'XD'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Mixed Doubles
                    </button>
                  </div>
                </div>

                {/* Category Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {filteredCategories.map((cat) => {
                    const isSelected = !!selectedCats[cat.id];
                    const { eligible, reason } = checkPlayerEligibility(cat);
                    const isDoubles = cat.event_type !== 'SINGLES';

                    return (
                      <div
                        key={cat.id}
                        onClick={() => eligible && handleToggleCategory(cat)}
                        className={`relative p-4 rounded-xl border transition-all cursor-pointer ${
                          !eligible
                            ? 'opacity-40 bg-slate-950/40 border-slate-900 cursor-not-allowed'
                            : isSelected
                            ? 'bg-emerald-500/10 border-emerald-500 shadow-md shadow-emerald-500/10'
                            : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-white tracking-wide">{cat.code}</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                                {cat.event_type}
                              </span>
                              {cat.min_combined_age && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 border border-amber-400/30">
                                  Combined {cat.min_combined_age}+
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-300 font-medium mt-0.5 line-clamp-1">{cat.name}</div>
                          </div>

                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                              isSelected
                                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                : 'border-slate-700 bg-slate-900'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                        </div>

                        {/* Live Entry Count & Prize Unlocked Status */}
                        <div className="space-y-1.5 pt-2 border-t border-slate-800/60 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              Live Entries:{' '}
                              <strong className="text-white">{cat.entry_count || 0}</strong> / {cat.draw_size}
                            </span>
                            <span className="font-bold text-emerald-400">{formatCurrency(cat.entry_fee)}</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Prize Bracket:</span>
                            <span className="text-amber-300 font-semibold truncate max-w-[180px]">
                              {cat.unlocked_prize_tier || 'Tier 1 Locked'}
                            </span>
                          </div>

                          {!eligible && (
                            <div className="text-[10px] text-red-400 font-semibold pt-1">
                              ✗ {reason}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* STEP 2: INDEPENDENT PER-CATEGORY DOUBLES PARTNER CARDS */}
              {Object.values(selectedCats).some((c) => c.category.event_type !== 'SINGLES') && (
                <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-slate-950 font-black text-sm">
                        2
                      </span>
                      <div>
                        <h2 className="text-lg font-bold text-white">Doubles Partner Details &amp; Combined Age</h2>
                        <p className="text-xs text-slate-400">
                          Assign a different or same partner per category, or choose &quot;Partner not confirmed&quot; to add them later.
                        </p>
                      </div>
                    </div>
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

            {/* Right 4 Cols: Step 3: Sticky Cart & Zero-Fee UPI Payment */}
            <div className="lg:col-span-4 sticky top-6 space-y-6">
              <div className="p-6 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 shadow-2xl space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    Checkout Summary
                  </h3>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    {Object.keys(selectedCats).length} Selected
                  </span>
                </div>

                {/* Selected Categories Item List */}
                {Object.keys(selectedCats).length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs">
                    No categories selected yet. Click any eligible category to add to your registration cart.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {Object.values(selectedCats).map(({ category }) => (
                      <div
                        key={category.id}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs"
                      >
                        <div>
                          <div className="font-bold text-white">{category.code}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[160px]">{category.name}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-200">{formatCurrency(category.entry_fee)}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleCategory(category)}
                            className="text-slate-500 hover:text-red-400 transition"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Fee Breakdown */}
                <div className="space-y-2 pt-2 border-t border-slate-800 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Entry Subtotal:</span>
                    <span>{formatCurrency(selectedCounts.totalFee)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400 font-semibold">
                    <span>Platform Convenience Fee:</span>
                    <span>₹0.00 (Free)</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-white pt-2 border-t border-slate-800">
                    <span>Total Payable:</span>
                    <span className="text-emerald-400">{formatCurrency(selectedCounts.totalFee)}</span>
                  </div>
                </div>

                {/* Dynamic UPI QR Code & Instructions */}
                {selectedCounts.totalFee > 0 && (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
                    <div className="text-center">
                      <div className="text-xs font-bold text-slate-300 uppercase tracking-wide mb-1">
                        Scan & Pay Zero Fee UPI
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Scan with GPay, PhonePe, Paytm, BHIM, or any UPI App
                      </p>
                    </div>

                    {/* QR Code Container */}
                    <div className="flex justify-center">
                      <div className="p-3 bg-white rounded-xl shadow-lg inline-block">
                        {/* Dynamic high-resolution QR data URI or SVG */}
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                            `upi://pay?pa=${selectedUpi}&pn=${encodeURIComponent(
                              tournament.title.slice(0, 30)
                            )}&am=${selectedCounts.totalFee}&cu=INR&tn=Reg+${p1Name.slice(0, 10)}`
                          )}`}
                          alt="UPI QR Code"
                          className="w-40 h-40"
                        />
                      </div>
                    </div>

                    {/* UPI ID selector with Copy Button */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Verified Organizer UPI:</span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="text-emerald-400 font-semibold hover:underline flex items-center gap-1"
                        >
                          {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedUpi ? 'Copied!' : 'Copy'}
                        </button>
                      </div>

                      <select
                        value={selectedUpi}
                        onChange={(e) => setSelectedUpi(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
                      >
                        {(tournament.upi_ids || []).map((id) => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Mobile UPI App Deep Link Button */}
                    <a
                      href={`upi://pay?pa=${selectedUpi}&pn=${encodeURIComponent(
                        tournament.title.slice(0, 30)
                      )}&am=${selectedCounts.totalFee}&cu=INR&tn=Tournament+Registration`}
                      className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                      Open in Mobile UPI App
                    </a>
                  </div>
                )}

                {/* UTR Input & Screenshot Upload */}
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
                      12-Digit UTR / Ref Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 432109876543"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono text-sm uppercase placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                    <span className="text-[10px] text-slate-500">Found in payment confirmation under UPI Ref / UTR</span>
                  </div>

                  {/* Screenshot File Upload */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1">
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
                      <div className="relative p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                        <img
                          src={screenshotPreview}
                          alt="Screenshot"
                          className="w-12 h-12 object-cover rounded-lg"
                        />
                        <div className="text-xs truncate flex-1">
                          <div className="font-semibold text-white truncate">
                            {screenshotFile?.name || 'receipt.jpg'}
                          </div>
                          <div className="text-[10px] text-emerald-400 font-medium">
                            Ready for upload
                            {screenshotFile ? ` (${Math.max(1, Math.round(screenshotFile.size / 1024))} KB)` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (screenshotPreview && screenshotPreview.startsWith('blob:')) {
                              URL.revokeObjectURL(screenshotPreview);
                            }
                            setScreenshotFile(null);
                            setScreenshotPreview(null);
                          }}
                          className="text-slate-500 hover:text-red-400 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-3 px-4 border border-dashed border-slate-800 hover:border-emerald-500/50 rounded-xl bg-slate-950/60 text-center text-xs text-slate-400 flex items-center justify-center gap-2 transition"
                      >
                        <Upload className="w-4 h-4 text-emerald-400" />
                        Upload UPI Screenshot (PNG/JPG)
                      </button>
                    )}
                  </div>
                </div>

                {/* Error Banner */}
                {submitError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Submit Checkout Button */}
                <button
                  type="submit"
                  disabled={submitting || Object.keys(selectedCats).length === 0}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-emerald-500/20 transition transform active:scale-95"
                >
                  {submitting ? 'Submitting Registration...' : `Complete Registration (${formatCurrency(selectedCounts.totalFee)})`}
                </button>
              </div>
            </div>
          </div>
        </form>
      </section>

      {/* ------------------------------------------------------------------- */}
      {/* 4. FAQ ACCORDION SECTION                                            */}
      {/* ------------------------------------------------------------------- */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-800">
        <div className="text-center space-y-2 mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-400 text-xs font-semibold uppercase">
            <HelpCircle className="w-3.5 h-3.5 text-emerald-400" /> Player Help Center
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">Frequently Asked Questions</h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between text-sm font-bold text-white hover:text-emerald-400 transition"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="p-4 pt-0 text-xs text-slate-400 leading-relaxed border-t border-slate-800/40">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Toast Notification */}
      {passCopiedToast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span>{passCopiedToast}</span>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* 5. PLAYER ENTRY PASS & VIRAL WHATSAPP SHARE CARD MODAL              */}
      {/* ------------------------------------------------------------------- */}
      {successResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md animate-fadeIn overflow-y-auto">
          <div className="relative w-full max-w-xl my-6 space-y-4">
            {/* The Printable Player Entry Pass Card */}
            <div className="printable-pass p-6 sm:p-8 rounded-3xl bg-slate-900 border-2 border-emerald-500/40 shadow-2xl space-y-6 relative overflow-hidden">
              {/* Ticket Watermark & Top Accents */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute bottom-0 left-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

              {/* Pass Header */}
              <div className="flex items-start justify-between border-b border-slate-800 pb-4 gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm tracking-wider uppercase text-emerald-400">
                      ShuttlePro Accreditation
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-300">
                      OFFICIAL PASS
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                    {tournament?.title || 'Badminton Championship'}
                  </h2>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" /> {tournament?.venue}
                  </p>
                </div>

                {/* Status Badge */}
                <div className="text-right flex-shrink-0">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    <Clock className="w-3 h-3" />
                    Pending Verification
                  </span>
                  <div className="text-[10px] font-mono text-slate-400 mt-1">
                    Cutoff: {tournament?.age_cutoff_date}
                  </div>
                </div>
              </div>

              {/* Reference & Barcode Visual */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800 gap-3">
                <div>
                  <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Registration Reference ID
                  </div>
                  <div className="text-xl font-black font-mono text-emerald-400 tracking-wider">
                    {successResult.registration_ref}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                    UTR: <span className="text-white font-bold">{successResult.utr_number}</span>
                  </div>
                </div>

                {/* Simulated Barcode Graphic */}
                <div className="text-right sm:text-right">
                  <div className="inline-block bg-white p-2 rounded-lg">
                    <div className="flex items-center gap-[2px] h-9">
                      {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 4, 1, 2, 3].map((w, i) => (
                        <div
                          key={i}
                          className="bg-slate-950 h-full"
                          style={{ width: `${w * 1.5}px` }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mt-1">
                    MATCH-DAY ACCESS CODE
                  </div>
                </div>
              </div>

              {/* Player Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Player Name</div>
                  <div className="font-bold text-white text-sm truncate mt-0.5">
                    {successResult.primary_player_name}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Phone Number</div>
                  <div className="font-mono font-bold text-slate-200 text-xs truncate mt-0.5">
                    {successResult.primary_phone}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Player City</div>
                  <div className="font-bold text-slate-200 text-xs truncate mt-0.5">
                    {p1City || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Registered Categories List */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 uppercase">
                  <span>Registered Events ({successResult.registered_categories.length})</span>
                  <span>Entry Fee</span>
                </div>
                <div className="divide-y divide-slate-800/60 space-y-2">
                  {successResult.registered_categories.map((c, i) => (
                    <div key={c.category_id || i} className="flex justify-between items-center text-xs pt-1.5">
                      <div>
                        <span className="font-bold text-white">
                          <span className="text-emerald-400 font-mono font-black mr-1.5">{c.category_code}</span>
                          {c.category_name}
                        </span>
                        {c.player2_name && (
                          <div className="text-[11px] text-slate-400">
                            Partner: <strong className="text-slate-300">{c.player2_name}</strong>
                          </div>
                        )}
                      </div>
                      <span className="font-mono font-bold text-slate-300">{formatCurrency(c.entry_fee)}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-3 border-t border-slate-800 flex justify-between font-black text-sm text-white">
                  <span>Total Fee Paid (Direct Zero-Fee UPI):</span>
                  <span className="text-emerald-400 font-mono text-base">
                    {formatCurrency(successResult.expected_amount)}
                  </span>
                </div>
              </div>

              {/* Accreditation Note */}
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/60 text-[11px] text-slate-400 flex items-start gap-2">
                <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Please present this digital pass or a printed copy at the accreditation desk on match day for
                  kit bag collection and ID verification.
                </span>
              </div>
            </div>

            {/* Action & Sharing Controls (Hidden when printing) */}
            <div className="no-print space-y-2.5">
              {/* WhatsApp Viral Share Button (Big Green Button) */}
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#25D366] hover:bg-[#20ba59] active:scale-[0.98] text-slate-950 font-black text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-xl shadow-[#25D366]/20"
              >
                <MessageCircle className="w-5 h-5 fill-slate-950" />
                <span>Share on WhatsApp &bull; Invite Competitors</span>
              </button>

              {/* Secondary Actions Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyInviteText}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-4 h-4 text-cyan-400" />
                  Copy Invite
                </button>

                <button
                  type="button"
                  onClick={handlePrintPass}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-amber-400" />
                  Print Pass (PDF)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSuccessResult(null);
                    router.push(`/tournaments/${slug}/draws`);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20"
                >
                  <Trophy className="w-4 h-4" />
                  Live Draws
                </button>
              </div>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setSuccessResult(null)}
                  className="text-xs text-slate-500 hover:text-white transition font-medium"
                >
                  &times; Dismiss and return to tournament page
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
