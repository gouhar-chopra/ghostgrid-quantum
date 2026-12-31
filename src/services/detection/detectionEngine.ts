import { DETECTION_RULES } from '@/src/constants';
import type { EventType, RiskLevel, ScoreFactor, SecurityEvent } from '@/src/types';

export function scoreToRiskLevel(score: number): RiskLevel {
  if (score >= 75) return 'Critical';
  if (score >= 50) return 'High';
  if (score >= 25) return 'Medium';
  return 'Low';
}

export interface DetectionEvaluation {
  matchedRuleIds: string[];
  scoreDelta: number;
  newTotalScore: number;
  newRiskLevel: RiskLevel;
  severity: RiskLevel;
  status: 'Logged' | 'Flagged';
}

export interface SessionScoreBreakdown {
  totalScore: number;
  riskLevel: RiskLevel;
  factors: ScoreFactor[];
  ruleCounts: Record<string, number>;
}

const SEVERITY_ORDER: Record<RiskLevel, number> = {
  Low: 0,
  Medium: 1,
  High: 2,
  Critical: 3,
};

function highestSeverity(ruleIds: string[], fallback: RiskLevel): RiskLevel {
  let current = fallback;
  for (const id of ruleIds) {
    const rule = DETECTION_RULES.find((r) => r.id === id);
    if (rule && SEVERITY_ORDER[rule.severity] > SEVERITY_ORDER[current]) {
      current = rule.severity;
    }
  }
  return current;
}

/**
 * Computes deterministic threat score (0-100) and transparent factor breakdown
 * from stored session events. Enforces per-rule occurrence caps to prevent
 * unbounded score inflation from repeated identical actions.
 */
export function calculateSessionScoreBreakdown(events: SecurityEvent[]): SessionScoreBreakdown {
  const ruleCounts: Record<string, number> = {};

  for (const ev of events) {
    for (const ruleId of ev.detectionRuleIds) {
      ruleCounts[ruleId] = (ruleCounts[ruleId] || 0) + 1;
    }
  }

  let rawTotal = 0;
  const factors: ScoreFactor[] = [];

  for (const rule of DETECTION_RULES) {
    const count = ruleCounts[rule.id] || 0;
    if (count === 0) continue;
    const capped = Math.min(count, rule.maxOccurrencesScored);
    const pointsContributed = capped * rule.weight;
    rawTotal += pointsContributed;
    factors.push({
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      occurrences: count,
      pointsContributed,
    });
  }

  const totalScore = Math.min(100, Math.max(0, Math.round(rawTotal)));
  return {
    totalScore,
    riskLevel: scoreToRiskLevel(totalScore),
    factors: factors.sort((a, b) => b.pointsContributed - a.pointsContributed),
    ruleCounts,
  };
}

/**
 * Evaluates a single candidate simulated event against deterministic rules
 * using the existing events recorded for the session.
 */
export function evaluateSimulatedEvent(
  input: {
    eventType: EventType;
    command?: string;
    isSensitiveFile?: boolean;
    requestedSeverity?: RiskLevel;
  },
  existingEvents: SecurityEvent[],
): DetectionEvaluation {
  const matched = new Set<string>();
  const cmd = (input.command || '').trim().toLowerCase();

  // Rule matching
  if (input.isSensitiveFile || (input.eventType === 'File Access' && cmd.includes('cat '))) {
    matched.add('RULE-DEC-01');
  }

  if (input.eventType === 'Authentication Anomaly') {
    matched.add('RULE-AUTH-02');
  }

  if (input.eventType === 'Automated Pattern') {
    matched.add('RULE-AUTO-05');
  }

  if (input.eventType === 'Unknown Command') {
    const priorUnknowns = existingEvents.filter((e) => e.eventType === 'Unknown Command').length;
    if (priorUnknowns >= 1) {
      matched.add('RULE-CMD-03');
    } else {
      matched.add('RULE-RECON-06');
    }
  }

  if (input.eventType === 'Command Execution') {
    if (cmd === 'ls' || cmd === 'pwd' || cmd === 'whoami' || cmd === 'status') {
      matched.add('RULE-RECON-06');
    }
    const recentCommands = existingEvents.slice(0, 5);
    const hasRecon = recentCommands.some(
      (e) =>
        e.eventType === 'Command Execution' &&
        (String(e.metadata?.command || '').includes('whoami') ||
          String(e.metadata?.command || '').includes('pwd')),
    );
    if (hasRecon && (cmd === 'ls' || cmd.startsWith('cat '))) {
      matched.add('RULE-SEQ-04');
    }
  }

  const matchedRuleIds = Array.from(matched).slice(0, 10);
  const before = calculateSessionScoreBreakdown(existingEvents);

  const syntheticEvent: SecurityEvent = {
    eventId: 'eval',
    ownerUid: 'eval',
    sessionId: 'eval',
    eventType: input.eventType,
    title: 'eval',
    description: 'eval',
    severity: input.requestedSeverity || 'Low',
    source: 'eval',
    status: 'Logged',
    detectionRuleIds: matchedRuleIds,
    scoreDelta: 0,
    timestamp: new Date(),
    metadata: {},
  };

  const after = calculateSessionScoreBreakdown([syntheticEvent, ...existingEvents]);
  const scoreDelta = Math.max(0, after.totalScore - before.totalScore);
  const severity = highestSeverity(matchedRuleIds, input.requestedSeverity || 'Low');
  const status: 'Logged' | 'Flagged' =
    severity === 'High' || severity === 'Critical' || matchedRuleIds.length > 0 && scoreDelta >= 12
      ? 'Flagged'
      : 'Logged';

  return {
    matchedRuleIds,
    scoreDelta,
    newTotalScore: after.totalScore,
    newRiskLevel: after.riskLevel,
    severity,
    status,
  };
}
