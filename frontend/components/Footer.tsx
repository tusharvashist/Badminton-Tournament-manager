'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

export default function Footer() {
  const { isOrganizer, isPlayer } = useAuth();

  const hostHref = isOrganizer
    ? '/admin/tournaments/new'
    : '/login?role=organizer&redirect=/admin/tournaments/new';

  const adminHref = isOrganizer ? '/admin' : '/login?role=organizer&redirect=/admin';

  return (
    <footer className="bg-slate-950 border-t border-slate-900 py-6 text-xs text-slate-400 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-500 flex items-center justify-center font-bold text-slate-950 text-xs">
            S
          </div>
          <span>© {new Date().getFullYear()} ShuttlePro Badminton Engine • Multi-Tenant Platform</span>
        </div>
        <div className="flex items-center gap-6">
          <Link href="/" className="hover:text-white transition-colors">
            Directory
          </Link>
          {!isPlayer && (
            <Link href={hostHref} className="hover:text-white transition-colors">
              Host Event
            </Link>
          )}
          {!isPlayer && (
            <Link href={adminHref} className="hover:text-white transition-colors">
              Admin Console
            </Link>
          )}
          <Link href="/health" className="hover:text-white transition-colors">
            System Health
          </Link>
        </div>
      </div>
    </footer>
  );
}
