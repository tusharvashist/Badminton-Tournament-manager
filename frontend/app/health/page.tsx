'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Database,
  Server,
  Zap,
  ArrowLeft,
  Clock,
  ShieldCheck
} from 'lucide-react';
import { fetchHealth, HealthResponse } from '@/lib/api';

export default function HealthPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to health endpoint.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  const isDbConnected = health?.database?.connected;

  return (
    <div className="max-w-3xl mx-auto px-4 pt-8 space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Tournaments
      </Link>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              <Activity className="w-3.5 h-3.5 text-emerald-600" /> System Diagnostics
            </div>
            <h1 className="text-2xl font-black text-slate-900">API & Database Health</h1>
            <p className="text-xs text-slate-500">Live heartbeat probe directly monitoring FastAPI & PostgreSQL 16.</p>
          </div>

          <button
            onClick={checkHealth}
            disabled={loading}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Probing...' : 'Re-check Health'}
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Backend Connection Error</div>
              <p className="mt-0.5 text-red-800">{error}</p>
            </div>
          </div>
        )}

        {health && (
          <div className="space-y-5">
            {/* Overall Status Card */}
            <div
              className={`p-5 rounded-2xl border flex items-center justify-between ${
                isDbConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                    isDbConnected ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                  }`}
                >
                  {isDbConnected ? <CheckCircle2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                </div>
                <div>
                  <div className="text-base font-extrabold capitalize">
                    System Status: {health.status}
                  </div>
                  <div className="text-xs opacity-80 mt-0.5">
                    {isDbConnected
                      ? 'FastAPI backend and PostgreSQL database are operational.'
                      : 'FastAPI is online, but PostgreSQL is not responding on port 5432.'}
                  </div>
                </div>
              </div>

              <div className="text-right hidden sm:block">
                <div className="text-xs font-mono font-bold">{health.database.latency_ms} ms</div>
                <div className="text-[10px] text-slate-500">Latency</div>
              </div>
            </div>

            {/* Diagnostic Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {/* Server Info */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Server className="w-4 h-4 text-emerald-600" /> Backend Web Server
                </div>
                <div className="space-y-1.5 text-slate-600">
                  <div className="flex justify-between">
                    <span>Framework:</span>
                    <strong className="text-slate-900">FastAPI (Python)</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Application:</span>
                    <strong className="text-slate-900">{health.app_name}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Version:</span>
                    <strong className="text-slate-900">v{health.version}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Environment:</span>
                    <strong className="text-slate-900 uppercase">{health.environment}</strong>
                  </div>
                </div>
              </div>

              {/* Database Info */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Database className="w-4 h-4 text-emerald-600" /> Database Engine
                </div>
                <div className="space-y-1.5 text-slate-600">
                  <div className="flex justify-between">
                    <span>Database:</span>
                    <strong className="text-slate-900">{health.database.database}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Async Driver:</span>
                    <strong className="text-slate-900">asyncpg (SQLAlchemy 2.0)</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Connection:</span>
                    <span
                      className={`font-bold ${isDbConnected ? 'text-emerald-700' : 'text-red-600'}`}
                    >
                      {health.database.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Ping Latency:</span>
                    <strong className="text-slate-900 font-mono">{health.database.latency_ms} ms</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Error report if any */}
            {health.database.error && (
              <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs space-y-1">
                <span className="font-bold text-slate-800">Connection Log:</span>
                <p className="font-mono text-[11px] text-slate-600 break-all">{health.database.error}</p>
                <p className="text-[10px] text-slate-500 pt-1">
                  Start PostgreSQL using <code>docker compose up -d</code> inside <code>/backend</code> or update{' '}
                  <code>DATABASE_URL</code> in <code>backend/.env</code>.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Timestamp: {new Date(health.timestamp).toLocaleString()}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
