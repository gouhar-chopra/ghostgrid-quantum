import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  HelpCircle,
  RefreshCw,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { APP_VERSION } from '@/src/constants';
import { useAuth } from '@/src/contexts/AuthContext';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import {
  testFirestoreConnection,
  type ConnectivityResult,
} from '@/src/services/firebase/config';
import {
  checkGeminiConnectivity,
  fetchServerHealth,
} from '@/src/services/gemini/geminiService';
import type { GeminiCheckResult, HealthStatus } from '@/src/types';
import { formatDateTime } from '@/src/utils/exportUtils';

type HealthBadgeState = 'healthy' | 'degraded' | 'unavailable' | 'unknown';

export function SystemHealthPage() {
  const { user, authReady } = useAuth();
  const { reports, terminalPaused } = useGhostGrid();

  const [serverHealth, setServerHealth] = useState<(HealthStatus & { latencyMs: number }) | null>(null);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [firestoreCheck, setFirestoreCheck] = useState<ConnectivityResult | null>(null);
  const [geminiCheck, setGeminiCheck] = useState<GeminiCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkingGemini, setCheckingGemini] = useState(false);

  const runBaselineChecks = useCallback(async () => {
    setChecking(true);
    setServerErr(null);
    try {
      const [fsRes, srvRes] = await Promise.allSettled([
        testFirestoreConnection(),
        fetchServerHealth(),
      ]);
      if (fsRes.status === 'fulfilled') {
        setFirestoreCheck(fsRes.value);
      } else {
        setFirestoreCheck({
          connected: false,
          message: fsRes.reason instanceof Error ? fsRes.reason.message : 'Unable to reach Firestore.',
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
        });
      }
      if (srvRes.status === 'fulfilled') {
        setServerHealth(srvRes.value);
      } else {
        setServerHealth(null);
        setServerErr(srvRes.reason instanceof Error ? srvRes.reason.message : 'Backend unreachable.');
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runBaselineChecks();
  }, [runBaselineChecks]);

  const handleCheckGemini = async () => {
    if (checkingGemini) return;
    setCheckingGemini(true);
    try {
      const result = await checkGeminiConnectivity();
      setGeminiCheck(result);
    } catch (err) {
      setGeminiCheck({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to verify Gemini connectivity.',
        errorCode: 'NETWORK_ERROR',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setCheckingGemini(false);
    }
  };

  const lastReport = reports[0] || null;

  const geminiState: HealthBadgeState = (() => {
    if (geminiCheck) {
      if (geminiCheck.ok) {
        return (geminiCheck.latencyMs ?? 0) > 8000 ? 'degraded' : 'healthy';
      }
      if (geminiCheck.errorCode === 'RATE_LIMITED' || geminiCheck.errorCode === 'TIMEOUT') {
        return 'degraded';
      }
      return 'unavailable';
    }
    if (serverErr) return 'unknown';
    if (!serverHealth) return 'unknown';
    return serverHealth.geminiConfigured ? 'unknown' : 'unavailable';
  })();

  const serverState: HealthBadgeState = serverErr
    ? 'unavailable'
    : !serverHealth
      ? 'unknown'
      : serverHealth.status === 'ok'
        ? serverHealth.latencyMs > 2500
          ? 'degraded'
          : 'healthy'
        : 'degraded';

  const authState: HealthBadgeState = !authReady
    ? 'unknown'
    : user
      ? 'healthy'
      : 'unavailable';

  const firestoreState: HealthBadgeState = !firestoreCheck
    ? 'unknown'
    : firestoreCheck.connected
      ? firestoreCheck.latencyMs > 3000
        ? 'degraded'
        : 'healthy'
      : 'unavailable';

  const StatusBadge = ({ state }: { state: HealthBadgeState }) => {
    if (state === 'healthy') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#20C997]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Healthy
        </span>
      );
    }
    if (state === 'degraded') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5A623]">
          <AlertTriangle className="w-3.5 h-3.5" />
          Degraded
        </span>
      );
    }
    if (state === 'unavailable') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EF6464]">
          <XCircle className="w-3.5 h-3.5" />
          Unavailable
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8996A8]">
        <HelpCircle className="w-3.5 h-3.5" />
        Unknown
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EDF5]">System Health</h1>
          <p className="text-xs text-[#8996A8] mt-0.5">
            Live infrastructure diagnostics — completely separate from simulated decoy threat scores.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={() => void runBaselineChecks()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#151E2B] hover:bg-[#1B2635] border border-[#263345] text-[#E7EDF5] rounded-md disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            Refresh Checks
          </button>
          <button
            type="button"
            disabled={checkingGemini}
            onClick={() => void handleCheckGemini()}
            className="px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md cursor-pointer whitespace-nowrap"
          >
            {checkingGemini ? 'Testing API...' : 'Run Gemini API Check'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Firebase Auth */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#20C997]" />
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Firebase Authentication</h2>
            </div>
            <StatusBadge state={authState} />
          </div>
          <p className="text-xs text-[#8996A8]">
            {!authReady
              ? 'Initializing authentication state...'
              : user
                ? `Authenticated session verified for ${user.email || user.uid}.`
                : 'No active authenticated session.'}
          </p>
        </div>

        {/* Cloud Firestore */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-[#3B82F6]" />
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Cloud Firestore</h2>
            </div>
            <StatusBadge state={firestoreState} />
          </div>
          <p className="text-xs text-[#8996A8]">
            {firestoreCheck ? firestoreCheck.message : 'Running live reachability probe...'}
          </p>
          {firestoreCheck && (
            <p className="font-mono text-[11px] text-[#657386] tabular-nums">
              Latency: {firestoreCheck.latencyMs}ms · Checked{' '}
              {formatDateTime(firestoreCheck.checkedAt)}
            </p>
          )}
        </div>

        {/* Express Backend API Server */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Server className="w-4 h-4 text-[#20C997]" />
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Backend API Server</h2>
            </div>
            <StatusBadge state={serverState} />
          </div>
          <p className="text-xs text-[#8996A8]">
            {serverErr
              ? `Health check failed: ${serverErr}`
              : serverHealth
                ? `Express server responded cleanly (v${serverHealth.version}).`
                : 'Checking /api/health endpoint...'}
          </p>
          {serverHealth && (
            <p className="font-mono text-[11px] text-[#657386] tabular-nums">
              Latency: {serverHealth.latencyMs}ms · Uptime: {serverHealth.uptimeSeconds}s
            </p>
          )}
        </div>

        {/* Server-Side Gemini API */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-4 h-4 text-[#F5A623]" />
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Gemini API Backend</h2>
            </div>
            <StatusBadge state={geminiState} />
          </div>
          <p className="text-xs text-[#8996A8]">
            {geminiCheck
              ? geminiCheck.ok
                ? `Live API response received from ${geminiCheck.model} (${geminiCheck.latencyMs}ms).`
                : geminiCheck.error
              : serverErr
                ? 'Cannot inspect Gemini configuration while backend server is unreachable.'
                : serverHealth
                  ? serverHealth.geminiConfigured
                    ? `Server key detected (${serverHealth.model}), not yet live-verified. Click "Run Gemini API Check" to test.`
                    : 'Server reports GEMINI_API_KEY is not configured in Settings > Secrets.'
                  : 'Checking backend health endpoint...'}
          </p>
          <p className="font-mono text-[11px] text-[#657386]">
            Last successful report:{' '}
            {lastReport ? formatDateTime(lastReport.generatedAt) : 'None yet'}
          </p>
        </div>

        {/* Simulation Engine */}
        <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-3 md:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#20C997]" />
              <h2 className="text-sm font-semibold text-[#E7EDF5]">Simulation Engine</h2>
            </div>
            <StatusBadge state={terminalPaused ? 'degraded' : 'healthy'} />
          </div>
          <p className="text-xs text-[#8996A8]">
            {terminalPaused
              ? 'Decoy terminal simulation is currently paused by the operator.'
              : 'Allowlisted in-memory command parser and deterministic rule engine are active.'}
          </p>
          <p className="font-mono text-[11px] text-[#657386] tabular-nums">
            App Version: {APP_VERSION}
            {serverHealth ? ` · Model: ${serverHealth.model}` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
