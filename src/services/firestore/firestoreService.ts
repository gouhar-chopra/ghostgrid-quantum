import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { FIELD_LIMITS } from '@/src/constants';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '@/src/services/firebase/config';
import type {
  AppPage,
  DecoySession,
  DefaultSimulationMode,
  EventStatus,
  EventType,
  NotificationItem,
  NotificationType,
  RiskLevel,
  SecurityEvent,
  SessionStatus,
  SimulationSettings,
  SimulationType,
  ThreatReport,
} from '@/src/types';
import { toDate } from '@/src/utils/exportUtils';

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

function clamp(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sortByTimeDesc<T>(items: T[], getField: (item: T) => Parameters<typeof toDate>[0]): T[] {
  return [...items].sort((a, b) => {
    const ta = toDate(getField(a))?.getTime() ?? 0;
    const tb = toDate(getField(b))?.getTime() ?? 0;
    return tb - ta;
  });
}

// ---------- Subscriptions (strictly owner-scoped & bounded with limit) ----------

export function subscribeSessions(
  uid: string,
  onData: (sessions: DecoySession[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'decoySessions';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }) as DecoySession);
      onData(sortByTimeDesc(items, (s) => s.lastActivityAt));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeEvents(
  uid: string,
  onData: (events: SecurityEvent[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'securityEvents';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }) as SecurityEvent);
      onData(sortByTimeDesc(items, (e) => e.timestamp));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeReports(
  uid: string,
  onData: (reports: ThreatReport[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'threatReports';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }) as ThreatReport);
      onData(sortByTimeDesc(items, (r) => r.generatedAt));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'notifications';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }) as NotificationItem);
      onData(sortByTimeDesc(items, (n) => n.createdAt));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeSettings(
  uid: string,
  onData: (settings: SimulationSettings | null) => void,
): Unsubscribe {
  const path = `simulationSettings/${uid}`;
  return onSnapshot(
    doc(db, 'simulationSettings', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as SimulationSettings) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

// ---------- Mutations ----------

export async function createDecoySession(input: {
  ownerUid: string;
  sessionName: string;
  simulationType: SimulationType;
  isDemo: boolean;
}): Promise<string> {
  const sessionId = sanitizeId(input.isDemo ? 'demo' : 'sess');
  const path = `decoySessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'decoySessions', sessionId), {
      sessionId,
      ownerUid: input.ownerUid,
      sessionName: clamp(input.sessionName, FIELD_LIMITS.sessionNameMax) || 'Decoy Session',
      status: 'Active' as SessionStatus,
      threatScore: 0,
      riskLevel: 'Low' as RiskLevel,
      eventCount: 0,
      simulationType: input.simulationType,
      isDemo: input.isDemo,
      startedAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    });
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDecoySession(
  sessionId: string,
  patch: Partial<Pick<DecoySession, 'sessionName' | 'status' | 'threatScore' | 'riskLevel' | 'eventCount'>>,
): Promise<void> {
  const path = `decoySessions/${sessionId}`;
  const cleanPatch: Record<string, unknown> = {
    lastActivityAt: serverTimestamp(),
  };
  if (patch.sessionName !== undefined) {
    cleanPatch.sessionName = clamp(patch.sessionName, FIELD_LIMITS.sessionNameMax);
  }
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.threatScore !== undefined) {
    cleanPatch.threatScore = Math.min(100, Math.max(0, Math.round(patch.threatScore)));
  }
  if (patch.riskLevel !== undefined) cleanPatch.riskLevel = patch.riskLevel;
  if (patch.eventCount !== undefined) {
    cleanPatch.eventCount = Math.min(10000, Math.max(0, Math.round(patch.eventCount)));
  }
  try {
    await updateDoc(doc(db, 'decoySessions', sessionId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDecoySessionAndRelated(
  sessionId: string,
  relatedEventIds: string[],
  relatedReportIds: string[],
): Promise<void> {
  const path = `decoySessions/${sessionId}`;
  try {
    const batch = writeBatch(db);
    for (const eid of relatedEventIds.slice(0, 200)) {
      batch.delete(doc(db, 'securityEvents', eid));
    }
    for (const rid of relatedReportIds.slice(0, 100)) {
      batch.delete(doc(db, 'threatReports', rid));
    }
    batch.delete(doc(db, 'decoySessions', sessionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordSecurityEvent(input: {
  ownerUid: string;
  sessionId: string;
  eventType: EventType;
  title: string;
  description: string;
  severity: RiskLevel;
  source: string;
  status: EventStatus;
  detectionRuleIds: string[];
  scoreDelta: number;
  metadata?: Record<string, string | number | boolean>;
  sessionUpdate?: {
    threatScore: number;
    riskLevel: RiskLevel;
    eventCount: number;
    status?: SessionStatus;
  };
}): Promise<string> {
  const eventId = sanitizeId('evt');
  const path = `securityEvents/${eventId}`;
  const cleanMeta: Record<string, string | number | boolean> = {};
  if (input.metadata) {
    for (const [k, v] of Object.entries(input.metadata).slice(0, 10)) {
      if (v === undefined || v === null) continue;
      cleanMeta[k.slice(0, 40)] = typeof v === 'string' ? v.slice(0, 180) : v;
    }
  }
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'securityEvents', eventId), {
      eventId,
      ownerUid: input.ownerUid,
      sessionId: input.sessionId,
      eventType: input.eventType,
      title: clamp(input.title, FIELD_LIMITS.eventTitleMax) || 'Security event',
      description: clamp(input.description, FIELD_LIMITS.eventDescriptionMax) || 'Simulated activity logged.',
      severity: input.severity,
      source: clamp(input.source, FIELD_LIMITS.sourceMax) || 'decoy-terminal',
      status: input.status,
      detectionRuleIds: input.detectionRuleIds.slice(0, FIELD_LIMITS.maxRulesPerEvent),
      scoreDelta: Math.min(100, Math.max(0, Math.round(input.scoreDelta))),
      timestamp: serverTimestamp(),
      metadata: cleanMeta,
    });
    if (input.sessionUpdate) {
      const updatePayload: Record<string, unknown> = {
        threatScore: Math.min(100, Math.max(0, Math.round(input.sessionUpdate.threatScore))),
        riskLevel: input.sessionUpdate.riskLevel,
        eventCount: Math.min(10000, Math.max(0, Math.round(input.sessionUpdate.eventCount))),
        lastActivityAt: serverTimestamp(),
      };
      if (input.sessionUpdate.status) {
        updatePayload.status = input.sessionUpdate.status;
      }
      batch.update(doc(db, 'decoySessions', input.sessionId), updatePayload);
    }
    await batch.commit();
    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createInteractiveDemoBundle(input: {
  ownerUid: string;
  sessionName: string;
  events: Array<{
    eventType: EventType;
    title: string;
    description: string;
    severity: RiskLevel;
    source: string;
    status: EventStatus;
    detectionRuleIds: string[];
    scoreDelta: number;
    metadata: Record<string, string | number | boolean>;
  }>;
  finalThreatScore: number;
  finalRiskLevel: RiskLevel;
  createNotification: boolean;
  simulationType?: SimulationType;
  isDemo?: boolean;
}): Promise<string> {
  const isDemo = input.isDemo ?? true;
  const simulationType: SimulationType = input.simulationType ?? (isDemo ? 'Demo' : 'Interactive');
  const sessionId = sanitizeId(isDemo ? 'demo' : 'sess');
  const path = `decoySessions/${sessionId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'decoySessions', sessionId), {
      sessionId,
      ownerUid: input.ownerUid,
      sessionName: clamp(input.sessionName, FIELD_LIMITS.sessionNameMax),
      status: 'Active' as SessionStatus,
      threatScore: Math.min(100, Math.max(0, Math.round(input.finalThreatScore))),
      riskLevel: input.finalRiskLevel,
      eventCount: input.events.length,
      simulationType,
      isDemo,
      startedAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    });

    input.events.slice(0, 8).forEach((ev, idx) => {
      const eventId = `${sessionId}-e${idx + 1}`;
      batch.set(doc(db, 'securityEvents', eventId), {
        eventId,
        ownerUid: input.ownerUid,
        sessionId,
        eventType: ev.eventType,
        title: clamp(ev.title, FIELD_LIMITS.eventTitleMax),
        description: clamp(ev.description, FIELD_LIMITS.eventDescriptionMax),
        severity: ev.severity,
        source: clamp(ev.source, FIELD_LIMITS.sourceMax),
        status: ev.status,
        detectionRuleIds: ev.detectionRuleIds.slice(0, FIELD_LIMITS.maxRulesPerEvent),
        scoreDelta: Math.min(100, Math.max(0, Math.round(ev.scoreDelta))),
        timestamp: serverTimestamp(),
        metadata: ev.metadata,
      });
    });

    if (input.createNotification) {
      const notifId = sanitizeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        ownerUid: input.ownerUid,
        type: 'new_session' as NotificationType,
        title: 'Interactive demo session launched',
        description: `Simulated session ${sessionId} initialized with ${input.events.length} sample events (${input.finalRiskLevel} risk).`,
        read: false,
        targetPage: 'session-details' as AppPage,
        targetId: sessionId,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveThreatReport(input: {
  reportId: string;
  ownerUid: string;
  sessionId: string;
  title: string;
  classification: ThreatReport['classification'];
  threatScore: number;
  riskLevel: RiskLevel;
  summary: string;
  observedBehaviors: string[];
  evidence: string[];
  explanation: string;
  recommendations: string[];
  modelVersion: string;
  isSimulated: boolean;
}): Promise<string> {
  const reportId = input.reportId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64) || sanitizeId('rpt');
  const path = `threatReports/${reportId}`;
  try {
    await setDoc(doc(db, 'threatReports', reportId), {
      reportId,
      ownerUid: input.ownerUid,
      sessionId: input.sessionId,
      title: clamp(input.title, FIELD_LIMITS.reportTitleMax),
      classification: input.classification,
      threatScore: Math.min(100, Math.max(0, Math.round(input.threatScore))),
      riskLevel: input.riskLevel,
      summary: clamp(input.summary, FIELD_LIMITS.summaryMax),
      observedBehaviors: input.observedBehaviors.slice(0, FIELD_LIMITS.maxBehaviors).map((s) => clamp(s, 240)),
      evidence: input.evidence.slice(0, FIELD_LIMITS.maxEvidence).map((s) => clamp(s, 280)),
      explanation: clamp(input.explanation, FIELD_LIMITS.explanationMax),
      recommendations: input.recommendations.slice(0, FIELD_LIMITS.maxRecommendations).map((s) => clamp(s, 260)),
      modelVersion: clamp(input.modelVersion, 64),
      generatedAt: serverTimestamp(),
      isSimulated: input.isSimulated,
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteThreatReport(reportId: string): Promise<void> {
  const path = `threatReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'threatReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createNotification(input: {
  ownerUid: string;
  type: NotificationType;
  title: string;
  description: string;
  targetPage: AppPage;
  targetId?: string;
}): Promise<void> {
  const notificationId = sanitizeId('ntf');
  const path = `notifications/${notificationId}`;
  try {
    await setDoc(doc(db, 'notifications', notificationId), {
      notificationId,
      ownerUid: input.ownerUid,
      type: input.type,
      title: clamp(input.title, FIELD_LIMITS.notificationTitleMax),
      description: clamp(input.description, FIELD_LIMITS.notificationDescMax),
      read: false,
      targetPage: input.targetPage,
      targetId: clamp(input.targetId || '', 64),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of unreadIds.slice(0, 100)) {
      batch.update(doc(db, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function saveSimulationSettings(
  uid: string,
  patch: {
    defaultSimulationMode: DefaultSimulationMode;
    autoAnalyzeHighRisk: boolean;
    recordVerboseCommands: boolean;
    notifyHighRisk: boolean;
    notifySessions: boolean;
    notifyReports: boolean;
  },
): Promise<void> {
  const path = `simulationSettings/${uid}`;
  try {
    await updateDoc(doc(db, 'simulationSettings', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
