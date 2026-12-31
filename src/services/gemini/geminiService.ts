import { auth } from '@/src/services/firebase/config';
import type {
  GeminiCheckResult,
  HealthStatus,
  RiskLevel,
  SecurityEvent,
  ThreatClassification,
} from '@/src/types';
import { formatTimestampIso } from '@/src/utils/exportUtils';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  label: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function parseJsonSafe<T>(resp: Response): Promise<T | null> {
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function fetchServerHealth(): Promise<HealthStatus & { latencyMs: number }> {
  const started = performance.now();
  const resp = await fetchWithTimeout('/api/health', {}, 8_000, 'Backend health check');
  const data = await parseJsonSafe<HealthStatus>(resp);
  if (!resp.ok || !data) {
    throw new Error(`Health check returned HTTP ${resp.status}`);
  }
  return { ...data, latencyMs: Math.round(performance.now() - started) };
}

export async function checkGeminiConnectivity(): Promise<GeminiCheckResult> {
  const headers = await getAuthHeaders();
  const resp = await fetchWithTimeout(
    '/api/health/check-gemini',
    { method: 'POST', headers },
    16_000,
    'Gemini connectivity check',
  );
  const data = await parseJsonSafe<GeminiCheckResult & { errorCode?: string }>(resp);
  if (!resp.ok || !data) {
    return {
      ok: false,
      configured: data?.configured,
      model: data?.model,
      error: data?.error || `Gemini health check failed (HTTP ${resp.status}).`,
      errorCode: data?.errorCode,
      checkedAt: data?.checkedAt || new Date().toISOString(),
    };
  }
  return data;
}

export interface GeneratedReportPayload {
  reportId: string;
  sessionId: string;
  title: string;
  classification: ThreatClassification;
  threatScore: number;
  riskLevel: RiskLevel;
  summary: string;
  observedBehaviors: string[];
  evidence: string[];
  explanation: string;
  recommendations: string[];
  modelVersion: string;
  generatedAt: string;
  durationMs?: number;
  isSimulated: boolean;
}

export async function requestGeminiSessionAnalysis(input: {
  sessionId: string;
  sessionName: string;
  threatScore: number;
  riskLevel: RiskLevel;
  events: SecurityEvent[];
}): Promise<GeneratedReportPayload> {
  const headers = await getAuthHeaders();
  const prioritized = [...input.events]
    .sort((a, b) => {
      const aWeight = (a.detectionRuleIds.length > 0 ? 10 : 0) + a.scoreDelta;
      const bWeight = (b.detectionRuleIds.length > 0 ? 10 : 0) + b.scoreDelta;
      return bWeight - aWeight;
    })
    .slice(0, 30);

  const payload = {
    sessionId: input.sessionId,
    sessionName: input.sessionName,
    threatScore: input.threatScore,
    riskLevel: input.riskLevel,
    events: prioritized.map((ev) => ({
      eventId: ev.eventId,
      timestamp: formatTimestampIso(ev.timestamp),
      eventType: ev.eventType,
      title: ev.title,
      description: ev.description.slice(0, 180),
      severity: ev.severity,
      detectionRuleIds: ev.detectionRuleIds,
      scoreDelta: ev.scoreDelta,
    })),
  };

  const resp = await fetchWithTimeout(
    '/api/gemini/analyze-session',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    30_000,
    'Threat analysis',
  );

  const data = await parseJsonSafe<GeneratedReportPayload & { error?: string }>(resp);
  if (!resp.ok || !data) {
    throw new Error(data?.error || `Analysis request failed (HTTP ${resp.status}).`);
  }
  return data;
}

export async function requestGeneratedDecoyFile(input: {
  fileName: string;
  topic:
    | 'inventory_report'
    | 'maintenance_notes'
    | 'archived_audit_summary'
    | 'system_topology_draft';
}): Promise<{
  fileName: string;
  title: string;
  content: string;
  generatedAt: string;
  isSimulated: boolean;
}> {
  const headers = await getAuthHeaders();
  const resp = await fetchWithTimeout(
    '/api/gemini/generate-decoy-file',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    },
    22_000,
    'Decoy file generation',
  );
  const data = await parseJsonSafe<{
    fileName: string;
    title: string;
    content: string;
    generatedAt: string;
    isSimulated: boolean;
    error?: string;
  }>(resp);
  if (!resp.ok || !data) {
    throw new Error(data?.error || `Decoy file generation failed (HTTP ${resp.status}).`);
  }
  return data;
}
