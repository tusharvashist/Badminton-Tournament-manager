'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { INDIAN_STATES, getSuggestedCitiesForState } from '@/lib/indianLocations';
import { Lock, UserPlus, X, Shield, User } from 'lucide-react';
import InlineAlert from '@/components/InlineAlert';
import { formatFriendlyError } from '@/lib/utils';

export default function AuthModal() {
  const router = useRouter();
  const { showModal, closeAuthModal, openLoginModal, openSignupModal, login, register } = useAuth();

  const [roleTab, setRoleTab] = useState<'player' | 'organizer'>('player');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [regDob, setRegDob] = useState('1988-06-15');
  const [regGender, setRegGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [regState, setRegState] = useState('Haryana');
  const [regCity, setRegCity] = useState('Gurgaon');
  const [regClub, setRegClub] = useState('');

  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  if (!showModal) return null;

  const suggestedCities = getSuggestedCitiesForState(regState);

  const handleRoleSwitch = (nextRole: 'player' | 'organizer') => {
    setRoleTab(nextRole);
    setLoginError(null);
    setRegError(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const authUser = await login(loginEmail.trim(), loginPassword, roleTab);
      router.push(authUser.role === 'player' ? '/player/dashboard' : '/admin');
    } catch (err: any) {
      setLoginError(formatFriendlyError(err, 'Invalid email or password.'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegLoading(true);
    try {
      const authUser = await register({
        role: roleTab,
        full_name: regFullName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        ...(roleTab === 'player'
          ? {
              dob: regDob,
              gender: regGender,
              state: regState,
              city: regCity.trim(),
              club_name: regClub.trim() || undefined,
            }
          : {}),
      });
      router.push(authUser.role === 'player' ? '/player/dashboard' : '/admin');
    } catch (err: any) {
      setRegError(formatFriendlyError(err, 'Registration failed. Please check your details.'));
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-md p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl space-y-4 my-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              {roleTab === 'player' ? <User className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {showModal === 'login' ? 'Sign In' : 'Create Account'}
              </h3>
              <p className="text-xs text-slate-400">
                {roleTab === 'player' ? 'Player account' : 'Organizer account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => handleRoleSwitch('player')}
            className={`min-h-[44px] py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              roleTab === 'player'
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
              roleTab === 'organizer'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Organizer
          </button>
        </div>

        {/* Sign In / Sign Up Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={openLoginModal}
            className={`min-h-[44px] py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              showModal === 'login'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Sign In
          </button>
          <button
            type="button"
            onClick={openSignupModal}
            className={`min-h-[44px] py-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              showModal === 'signup'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Sign Up
          </button>
        </div>

        {showModal === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder={roleTab === 'player' ? 'player@example.com' : 'organizer@example.com'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            {loginError && <InlineAlert variant="error">{loginError}</InlineAlert>}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition disabled:opacity-60"
            >
              {loginLoading ? 'Signing in...' : `Sign In as ${roleTab === 'player' ? 'Player' : 'Organizer'}`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {roleTab === 'player' ? 'Full Name *' : 'Organizer / Club Name *'}
              </label>
              <input
                type="text"
                required
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder={roleTab === 'player' ? 'Vikram Sharma' : 'Apex Badminton Club'}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Email *</label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password *</label>
                <input
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {roleTab === 'player' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Date of Birth *</label>
                    <input
                      type="date"
                      required
                      value={regDob}
                      onChange={(e) => setRegDob(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Gender *</label>
                    <select
                      value={regGender}
                      onChange={(e) => setRegGender(e.target.value as 'MALE' | 'FEMALE')}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">State *</label>
                    <select
                      required
                      value={regState}
                      onChange={(e) => setRegState(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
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
                    <input
                      type="text"
                      required
                      list="modal-player-cities"
                      value={regCity}
                      onChange={(e) => setRegCity(e.target.value)}
                      placeholder="Gurgaon"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                    <datalist id="modal-player-cities">
                      {suggestedCities.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Club / Academy (Optional)
                  </label>
                  <input
                    type="text"
                    value={regClub}
                    onChange={(e) => setRegClub(e.target.value)}
                    placeholder="e.g. Surjit Badminton Academy"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </>
            )}

            {regError && <InlineAlert variant="error">{regError}</InlineAlert>}

            <button
              type="submit"
              disabled={regLoading}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition disabled:opacity-60"
            >
              {regLoading
                ? 'Creating account...'
                : roleTab === 'player'
                ? 'Create Player Account'
                : 'Create Organizer Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
