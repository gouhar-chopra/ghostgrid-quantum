import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION = '1.0.0';
const GEMINI_MODEL = 'gemini-helium';
const PORT = Number(process.env.PORT || 3000);
const STARTED_AT = Date.now();

// Load Firebase projectId for cryptographic ID token verification (no IAM required)
let firebaseProjectId = process.env.VITE_FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId) {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  // Keep empty if unreadable; auth middleware will surface a clear error
}

// Shared Gemini client (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// JWKS cache for verifying Firebase ID tokens without firebase-admin IAM
interface CachedJwk {
  keys: Array<Record<string, unknown> & { kid?: string }>;
  expiresAt: number;
}

let jwkCache: CachedJwk | null = null;
const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getGoogleJwks(): Promise<Array<Record<string, unknown> & { kid?: string }>> {
  if (jwkCache && Date.now() < jwkCache.expiresAt) {
    return jwkCache.keys;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(JWKS_URL, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error('Unable to fetch token signing keys.');
    }
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    const ttlMs = maxAgeMatch ? Math.max(300, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
    const body = (await resp.json()) as {
      keys?: Array<Record<string, unknown> & { kid?: string }>;
    };
    const keys = Array.isArray(body.keys) ? body.keys : [];
    jwkCache = { keys, expiresAt: Date.now() + ttlMs };
    return keys;
  } finally {
    clearTimeout(timer);
  }
}

function base64UrlToBuffer(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedUser {
  uid: string;
  email: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  if (!firebaseProjectId) {
    throw new Error('Firebase project ID is not configured on the server.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  const keys = await getGoogleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    throw new Error('Unknown token signing key.');
  }

  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKey,
    format: 'jwk',
  });

  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
  const signature = base64UrlToBuffer(signatureB64);
  const isValid = crypto.verify('RSA-SHA256', signedContent, publicKey, signature);
  if (!isValid) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseProjectId}`;
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at claim.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
  };
}

interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token missing.' });
      return;
    }
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication token.';
    res.status(401).json({ error: message });
  }
}

// Per-user sliding window rate limiter for Gemini endpoints
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 12;
const requestBuckets = new Map<string, number[]>();

function checkRateLimit(uid: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = requestBuckets.get(uid) || [];
  const active = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = active[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    requestBuckets.set(uid, active);
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  requestBuckets.set(uid, active);
  return { allowed: true, retryAfterSec: 0 };
}

// Allowed enums & Zod validation schemas
const THREAT_CLASSIFICATIONS = [
  'No Suspicious Activity Detected',
  'Suspicious Access Behavior',
  'Unusual File Access',
  'Repeated Authentication Anomalies',
  'Automated Activity Pattern',
  'Unusual Command Sequence',
  'Other Suspicious Activity',
] as const;

const RISK_LEVELS = ['Low', 'Medium', 'High', 'Critical'] as const;

const AnalyzeSessionRequestSchema = z.object({
  sessionId: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_\-]+$/),
  sessionName: z.string().min(1).max(120),
  threatScore: z.number().min(0).max(100),
  riskLevel: z.enum(RISK_LEVELS),
  events: z
    .array(
      z.object({
        eventId: z.string().min(1).max(64),
        timestamp: z.string().min(1).max(64),
        eventType: z.string().min(1).max(64),
        title: z.string().min(1).max(140),
        description: z.string().min(1).max(600),
        severity: z.enum(RISK_LEVELS),
        detectionRuleIds: z.array(z.string().max(64)).max(10),
        scoreDelta: z.number().min(0).max(100),
      }),
    )
    .min(1)
    .max(50),
});

const GeminiAnalysisResponseSchema = z.object({
  title: z.string().min(3).max(160),
  classification: z.enum(THREAT_CLASSIFICATIONS),
  summary: z.string().min(10).max(1200),
  observedBehaviors: z.array(z.string().min(3).max(240)).min(1).max(10),
  evidence: z.array(z.string().min(3).max(280)).min(1).max(15),
  explanation: z.string().min(20).max(2000),
  recommendations: z.array(z.string().min(5).max(260)).min(1).max(10),
});

const GenerateDecoyFileRequestSchema = z.object({
  fileName: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[a-zA-Z0-9_\-\.]+$/),
  topic: z.enum([
    'inventory_report',
    'maintenance_notes',
    'archived_audit_summary',
    'system_topology_draft',
  ]),
});

const GeminiDecoyFileSchema = z.object({
  title: z.string().min(3).max(100),
  content: z.string().min(20).max(1800),
});

function sanitizePlainText(input: string, maxLen: number): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

function scoreToRiskLevel(score: number): (typeof RISK_LEVELS)[number] {
  if (score >= 75) return 'Critical';
  if (score >= 50) return 'High';
  if (score >= 25) return 'Medium';
  return 'Low';
}

function extractGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.toLowerCase().includes('timed out') || raw.includes('AbortError')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'Gemini analysis timed out. Please retry in a moment.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid') || raw.includes('400')) {
    return {
      status: 502,
      code: 'INVALID_REQUEST',
      message:
        'Gemini API rejected the request. Please check your GEMINI_API_KEY configuration in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 502,
      code: 'PERMISSION_DENIED',
      message:
        'Gemini API permission denied. Please verify the API key in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message: `Configured model (${GEMINI_MODEL}) was not found by the Gemini API.`,
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: `Gemini analysis failed: ${raw.slice(0, 220)}`,
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      const isTransient = msg.includes('503') || msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
  throw lastErr;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Health endpoint (public status without leaking secret values)
app.get('/api/health', (_req: Request, res: Response) => {
  const aiConfigured = getGeminiClient() !== null;
  res.json({
    status: 'ok',
    version: APP_VERSION,
    uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
    geminiConfigured: aiConfigured,
    model: GEMINI_MODEL,
    checkedAt: new Date().toISOString(),
  });
});

// Active Gemini API connectivity check (authenticated)
app.post('/api/health/check-gemini', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.user!.uid;
  const limit = checkRateLimit(uid);
  if (!limit.allowed) {
    res.status(429).json({
      ok: false,
      error: `Rate limit reached. Retry in ${limit.retryAfterSec}s.`,
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      ok: false,
      configured: false,
      error: 'GEMINI_API_KEY is not configured in the server environment (Settings > Secrets).',
      checkedAt: new Date().toISOString(),
    });
    return;
  }

  const started = Date.now();
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: 'Reply with OK',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      12_000,
      'Gemini health check',
    );
    const latencyMs = Date.now() - started;
    res.json({
      ok: Boolean(interaction.output_text?.trim()),
      configured: true,
      model: GEMINI_MODEL,
      latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({
      ok: false,
      configured: true,
      model: GEMINI_MODEL,
      error: mapped.message,
      errorCode: mapped.code,
      checkedAt: new Date().toISOString(),
    });
  }
});

// Threat session analysis via server-side Gemini Interactions API
app.post('/api/gemini/analyze-session', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.user!.uid;
  const limit = checkRateLimit(uid);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many analysis requests. Please wait ${limit.retryAfterSec} seconds and retry.`,
    });
    return;
  }

  const parsedInput = AnalyzeSessionRequestSchema.safeParse(req.body);
  if (!parsedInput.success) {
    res.status(400).json({
      error: 'Invalid session payload for threat analysis.',
      details: parsedInput.error.issues.slice(0, 5).map((i) => i.message),
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI threat reports.',
    });
    return;
  }

  const payload = parsedInput.data;
  const authoritativeScore = Math.round(Math.min(100, Math.max(0, payload.threatScore)));
  const authoritativeRiskLevel = scoreToRiskLevel(authoritativeScore);

  // Prioritize rule-triggered / elevated-severity events and cap to 30 to minimize latency
  const prioritized = [...payload.events]
    .sort((a, b) => {
      const aScore = (a.detectionRuleIds.length > 0 ? 10 : 0) + a.scoreDelta;
      const bScore = (b.detectionRuleIds.length > 0 ? 10 : 0) + b.scoreDelta;
      return bScore - aScore;
    })
    .slice(0, 30);

  const structuredEvents = prioritized.map((ev) => ({
    id: sanitizePlainText(ev.eventId, 64),
    t: sanitizePlainText(ev.timestamp, 32),
    type: sanitizePlainText(ev.eventType, 48),
    title: sanitizePlainText(ev.title, 120),
    desc: sanitizePlainText(ev.description, 180),
    sev: ev.severity,
    rules: ev.detectionRuleIds.map((r) => sanitizePlainText(r, 32)),
    delta: ev.scoreDelta,
  }));

  const totalRuleTriggers = payload.events.reduce((sum, ev) => sum + ev.detectionRuleIds.length, 0);
  const hasNoSuspiciousFindings = authoritativeScore === 0 && totalRuleTriggers === 0;

  const systemInstruction = [
    'Senior defensive cybersecurity analyst in GHOSTGRID (controlled fictional decoy simulation).',
    'Analyze strictly the provided event JSON; never invent events, IPs, files, timestamps, or actions.',
    'Distinguish recorded evidence (cite event id) from inferred significance.',
    'If deterministicScore is 0 and totalRuleTriggers is 0, classify as "No Suspicious Activity Detected" and explain that only routine/control events occurred.',
    'Keep output concise, clear, plain text (no HTML), valid JSON only.',
  ].join(' ');

  const prompt = JSON.stringify({
    sessionId: sanitizePlainText(payload.sessionId, 64),
    sessionName: sanitizePlainText(payload.sessionName, 120),
    deterministicScore: authoritativeScore,
    deterministicRisk: authoritativeRiskLevel,
    totalEventsSubmitted: payload.events.length,
    totalRuleTriggers,
    events: structuredEvents,
  });

  const startedAt = Date.now();
  try {
    const interaction = await callWithRetry(() =>
      withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          system_instruction: systemInstruction,
          input: `Generate a structured threat intelligence report from this decoy session log:\n${prompt}`,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                classification: { type: 'string', enum: [...THREAT_CLASSIFICATIONS] },
                summary: { type: 'string' },
                observedBehaviors: { type: 'array', items: { type: 'string' } },
                evidence: { type: 'array', items: { type: 'string' } },
                explanation: { type: 'string' },
                recommendations: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'title',
                'classification',
                'summary',
                'observedBehaviors',
                'evidence',
                'explanation',
                'recommendations',
              ],
            },
          },
        }),
        24_000,
        'Gemini analysis',
      ),
    );
    const durationMs = Date.now() - startedAt;
    console.log(
      `[GHOSTGRID] Gemini analyze-session completed in ${durationMs}ms (events=${payload.events.length}, sent=${structuredEvents.length})`,
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty analysis response.' });
      return;
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Gemini returned malformed JSON that failed validation.' });
      return;
    }

    const validated = GeminiAnalysisResponseSchema.safeParse(jsonBody);
    if (!validated.success) {
      res.status(502).json({
        error: 'Gemini analysis output did not match the required report schema.',
      });
      return;
    }

    const report = validated.data;
    const reportId = `rpt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    // Deterministic classification guard prevents labeling benign 0/100 sessions as suspicious
    const finalClassification = hasNoSuspiciousFindings
      ? 'No Suspicious Activity Detected'
      : report.classification === 'No Suspicious Activity Detected' && authoritativeScore >= 25
        ? 'Other Suspicious Activity'
        : report.classification;

    res.json({
      reportId,
      sessionId: payload.sessionId,
      title: sanitizePlainText(report.title, 160),
      classification: finalClassification,
      threatScore: authoritativeScore,
      riskLevel: authoritativeRiskLevel,
      summary: sanitizePlainText(report.summary, 1200),
      observedBehaviors: report.observedBehaviors.slice(0, 15).map((s) => sanitizePlainText(s, 240)),
      evidence: report.evidence.slice(0, 20).map((s) => sanitizePlainText(s, 280)),
      explanation: sanitizePlainText(report.explanation, 2000),
      recommendations: report.recommendations.slice(0, 15).map((s) => sanitizePlainText(s, 260)),
      modelVersion: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
      durationMs,
      isSimulated: true,
    });
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    console.warn(`[GHOSTGRID] Gemini analyze-session failed after ${durationMs}ms`);
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, errorCode: mapped.code });
  }
});

// Optional fictional decoy file content generator
app.post(
  '/api/gemini/generate-decoy-file',
  requireAuth,
  async (req: AuthedRequest, res: Response) => {
    const uid = req.user!.uid;
    const limit = checkRateLimit(uid);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many requests. Please wait ${limit.retryAfterSec} seconds.`,
      });
      return;
    }

    const parsedInput = GenerateDecoyFileRequestSchema.safeParse(req.body);
    if (!parsedInput.success) {
      res.status(400).json({ error: 'Invalid decoy file generation request.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const { fileName, topic } = parsedInput.data;
    const topicLabels: Record<string, string> = {
      inventory_report: 'fictional hardware asset inventory table for an imaginary company',
      maintenance_notes: 'fictional server maintenance checklist with placeholder IDs',
      archived_audit_summary: 'fictional quarterly compliance audit note with non-sensitive text',
      system_topology_draft: 'fictional conceptual network zone label draft without real IPs',
    };

    try {
      const interaction = await callWithRetry(() =>
        withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            system_instruction:
              'Generate strictly fictional, plain-text decoy document content for a cybersecurity training sandbox. Never include real personal information, real company names, passwords, tokens, API keys, or executable code. Clearly label the text as SIMULATED DECOY CONTENT at the top.',
            input: `Create a realistic yet completely fictional plain-text decoy file named "${fileName}" describing: ${topicLabels[topic]}. Keep under 1200 characters.`,
            generation_config: { thinking_level: 'minimal' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  content: { type: 'string' },
                },
                required: ['title', 'content'],
              },
            },
          }),
          18_000,
          'Decoy file generation',
        ),
      );

      const rawText = interaction.output_text?.trim() || '{}';
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Generated decoy content returned malformed JSON.' });
        return;
      }
      const validated = GeminiDecoyFileSchema.safeParse(parsedJson);
      if (!validated.success) {
        res.status(502).json({ error: 'Generated decoy content failed validation.' });
        return;
      }

      res.json({
        fileName,
        title: sanitizePlainText(validated.data.title, 100),
        content: sanitizePlainText(validated.data.content, 1800),
        generatedAt: new Date().toISOString(),
        isSimulated: true,
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, errorCode: mapped.code });
    }
  },
);

// Mount Vite in dev or serve static dist in production
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GHOSTGRID server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GHOSTGRID server:', err);
  process.exit(1);
});
