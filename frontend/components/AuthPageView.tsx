'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Mail,
  Lock,
  User,
  Phone,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Calendar,
  Tag,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { INDIAN_STATES, getSuggestedCitiesForState } from '@/lib/indianLocations';
import InlineAlert from '@/components/InlineAlert';
import { formatFriendlyError } from '@/lib/utils';

interface AuthPageViewProps {
  initialMode?: 'LOGIN' | 'REGISTER';
  defaultRole?: 'player' | 'organizer';
}

function getSafeRedirect(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  return trimmed;
}

function AuthPageViewInner({
  initialMode = 'LOGIN',
  defaultRole = 'player',
}: AuthPageViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authReady, isAuthenticated, isPlayer, isOrganizer, login, register } = useAuth();

  const roleParam = searchParams?.get('role');
  const resolvedInitialRole: 'player' | 'organizer' =
    roleParam === 'organizer' || roleParam === 'player' ? roleParam : defaultRole;
  const safeRedirect = getSafeRedirect(searchParams?.get('redirect') ?? null);

  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>(initialMode);
  const [role, setRole] = useState<'player' | 'organizer'>(resolvedInitialRole);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState('');

  const [playerDob, setPlayerDob] = useState('1988-06-15');
  const [playerGender, setPlayerGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [playerState, setPlayerState] = useState('Haryana');
  const [playerCity, setPlayerCity] = useState('Gurgaon');
  const [playerClub, setPlayerClub] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (roleParam === 'organizer' || roleParam === 'player') {
      setRole(roleParam);
    }
  }, [roleParam]);

  useEffect(() => {
    if (!authReady || !isAuthenticated) return;

    if (isOrganizer) {
      router.replace(safeRedirect || '/admin');
    } else if (isPlayer && role !== 'organizer' && roleParam !== 'organizer') {
      router.replace(
        safeRedirect && !safeRedirect.startsWith('/admin') ? safeRedirect : '/player/dashboard'
      );
    }
  }, [authReady, isAuthenticated, isOrganizer, isPlayer, role, roleParam, safeRedirect, router]);

  const handleRoleSwitch = (nextRole: 'player' | 'organizer') => {
    setRole(nextRole);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const resolvePostAuthTarget = (authRole?: string): string => {
    if (authRole === 'player') {
      return safeRedirect && !safeRedirect.startsWith('/admin') ? safeRedirect : '/player/dashboard';
    }
    return safeRedirect || '/admin';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const authUser = await login(loginEmail.trim(), loginPassword, role);
      setSuccessMsg('Signed in. Redirecting...');
      router.replace(resolvePostAuthTarget(authUser.role));
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (registerPassword !== registerConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (registerPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const authUser = await register({
        role,
        full_name: registerName.trim(),
        email: registerEmail.trim(),
        phone: registerPhone.trim(),
        password: registerPassword,
        ...(role === 'player'
          ? {
              dob: playerDob,
              gender: playerGender,
              state: playerState,
              city: playerCity.trim(),
              club_name: playerClub.trim() || undefined,
            }
          : {}),
      });
      setSuccessMsg('Account created. Redirecting...');
      router.replace(resolvePostAuthTarget(authUser.role));
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Registration failed. Please check your details.'));
    } finally {
      setLoading(false);
    }
  };

  const suggestedCities = getSuggestedCitiesForState(playerState);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <div className="max-w-lg w-full mx-auto px-4 pt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white font-semibold transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Tournaments
        </Link>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-extrabold text-white">
              {mode === 'LOGIN'
                ? role === 'player'
                  ? 'Player Sign In'
                  : 'Organizer Sign In'
                : role === 'player'
                ? 'Player Sign Up'
                : 'Organizer Sign Up'}
            </h1>
            <p className="text-xs text-slate-400">
              {role === 'player'
                ? 'Access your profile, registrations, and upcoming matches.'
                : 'Create tournaments, verify payments, and manage draws.'}
            </p>
          </div>

          {isPlayer && role === 'organizer' && (
            <InlineAlert variant="warning">
              You are signed in as a player. Sign in or sign up as an organizer to host tournaments.
            </InlineAlert>
          )}

          {/* Role Toggle */}
          <div className="grid grid-cols-2 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleRoleSwitch('player')}
              className={`min-h-[44px] py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
                role === 'player'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Player
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('organizer')}
              className={`min-h-[44px] py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
                role === 'organizer'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Organizer
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('LOGIN');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[44px] py-2 rounded-lg transition ${
                mode === 'LOGIN'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('REGISTER');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[44px] py-2 rounded-lg transition ${
                mode === 'REGISTER'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>

          {errorMsg && <InlineAlert variant="error">{errorMsg}</InlineAlert>}
          {successMsg && <InlineAlert variant="success">{successMsg}</InlineAlert>}

          {mode === 'LOGIN' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder={role === 'player' ? 'player@example.com' : 'organizer@example.com'}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Signing in...' : `Sign In as ${role === 'player' ? 'Player' : 'Organizer'}`}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {role === 'player' ? 'Full Name *' : 'Organizer / Club Name *'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    placeholder={role === 'player' ? 'Vikram Sharma' : 'Delhi Badminton Club'}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email *</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={registerEmail}
                      onChange={(e) => setRegisterEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone *</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="tel"
                      required
                      value={registerPhone}
                      onChange={(e) => setRegisterPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {role === 'player' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Date of Birth *
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                          type="date"
                          required
                          value={playerDob}
                          onChange={(e) => setPlayerDob(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Gender *</label>
                      <select
                        value={playerGender}
                        onChange={(e) => setPlayerGender(e.target.value as 'MALE' | 'FEMALE')}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">State *</label>
                      <select
                        required
                        value={playerState}
                        onChange={(e) => setPlayerState(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">City *</label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          required
                          list="auth-page-player-cities"
                          value={playerCity}
                          onChange={(e) => setPlayerCity(e.target.value)}
                          placeholder="Gurgaon"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                        <datalist id="auth-page-player-cities">
                          {suggestedCities.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Club / Academy (Optional)
                    </label>
                    <div className="relative">
                      <Tag className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={playerClub}
                        onChange={(e) => setPlayerClub(e.target.value)}
                        placeholder="e.g. Surjit Badminton Academy"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="password"
                      required
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="password"
                      required
                      value={registerConfirmPassword}
                      onChange={(e) => setRegisterConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2"
              >
                <span>
                  {loading
                    ? 'Creating account...'
                    : role === 'player'
                    ? 'Create Player Account'
                    : 'Create Organizer Account'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function AuthPageView(props: AuthPageViewProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AuthPageViewInner {...props} />
    </Suspense>
  );
}
