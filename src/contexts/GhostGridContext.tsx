import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DECOY_HOSTNAME,
  DEMO_SCENARIOS,
  INITIAL_VIRTUAL_FILES,
  SIMULATED_BANNER_TEXT,
} from '@/src/constants';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  calculateSessionScoreBreakdown,
  evaluateSimulatedEvent,
} from '@/src/services/detection/detectionEngine';
import {
  createInteractiveDemoBundle,
  createNotification,
  deleteDecoySessionAndRelated,
  deleteThreatReport,
  markAllNotificationsRead,
  markNotificationRead,
  recordSecurityEvent,
  saveSimulationSettings,
  saveThreatReport,
  subscribeEvents,
  subscribeNotifications,
  subscribeReports,
  subscribeSessions,
  subscribeSettings,
} from '@/src/services/firestore/firestoreService';
import {
  requestGeminiSessionAnalysis,
  requestGeneratedDecoyFile,
} from '@/src/services/gemini/geminiService';
import { executeSimulatedCommand, getTerminalPrompt } from '@/src/services/simulation/terminalEngine';
import type {
  AppPage,
  DecoySession,
  DefaultSimulationMode,
  DemoScenario,
  NotificationItem,
  SecurityEvent,
  SessionStatus,
  SimulationSettings,
  TerminalEntry,
  ThreatReport,
  ToastMessage,
  VirtualFile,
} from '@/src/types';

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function makeEntry(
  kind: TerminalEntry['kind'],
  text: string,
  prompt?: string,
): TerminalEntry {
  return {
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    text,
    prompt,
    timestamp: nowTimeStr(),
  };
}

function buildWelcomeEntries(sessionId?: string): TerminalEntry[] {
  return [
    makeEntry('system', `Connected to ${DECOY_HOSTNAME} (isolated sandbox node)`),
    makeEntry('system', SIMULATED_BANNER_TEXT),
    makeEntry(
      'system',
      sessionId
        ? `Session ${sessionId} mounted. Type "help" for allowlisted commands or trigger a scenario below.`
        : 'No active session selected. Click "Launch Interactive Demo" or start a new session to begin logging events.',
    ),
  ];
}

interface GhostGridContextValue {
  page: AppPage;
  selectedSessionId: string | null;
  navigate: (page: AppPage, sessionId?: string | null) => void;
  sessions: DecoySession[];
  events: SecurityEvent[];
  reports: ThreatReport[];
  notifications: NotificationItem[];
  settings: SimulationSettings | null;
  dataLoading: boolean;
  dataError: string | null;
  activeSession: DecoySession | null;
  activeSessionEvents: SecurityEvent[];
  terminalEntries: TerminalEntry[];
  commandHistory: string[];
  terminalPaused: boolean;
  virtualFiles: Record<string, VirtualFile>;
  analyzingSessionId: string | null;
  generatingDecoyFile: boolean;
  demoBusy: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  setActiveSession: (sessionId: string) => void;
  startNewSession: (name: string) => Promise<string | null>;
  launchInteractiveDemo: () => Promise<void>;
  resetDemoSessions: () => Promise<void>;
  setSessionStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  runTerminalCommand: (rawInput: string) => Promise<void>;
  triggerScenario: (scenario: DemoScenario) => Promise<void>;
  toggleTerminalPause: (paused: boolean) => void;
  clearTerminalBuffer: () => void;
  resetActiveTerminal: () => Promise<void>;
  analyzeSessionWithGemini: (
    sessionId: string,
    options?: { forceRefresh?: boolean },
  ) => Promise<ThreatReport | null>;
  generateDecoyFileWithGemini: (
    fileName: string,
    topic:
      | 'inventory_report'
      | 'maintenance_notes'
      | 'archived_audit_summary'
      | 'system_topology_draft',
  ) => Promise<boolean>;
  removeReport: (reportId: string) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  updateSettings: (patch: {
    defaultSimulationMode: DefaultSimulationMode;
    autoAnalyzeHighRisk: boolean;
    recordVerboseCommands: boolean;
    notifyHighRisk: boolean;
    notifySessions: boolean;
    notifyReports: boolean;
  }) => Promise<void>;
}

const GhostGridContext = createContext<GhostGridContextValue | null>(null);

export function GhostGridProvider({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth();
  const uid = user?.uid;

  const [page, setPage] = useState<AppPage>('dashboard');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const [sessions, setSessions] = useState<DecoySession[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [reports, setReports] = useState<ThreatReport[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<SimulationSettings | null>(null);

  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>(() =>
    buildWelcomeEntries(),
  );
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [terminalPaused, setTerminalPaused] = useState(false);
  const [virtualFiles, setVirtualFiles] = useState<Record<string, VirtualFile>>(
    INITIAL_VIRTUAL_FILES,
  );
  const [analyzingSessionId, setAnalyzingSessionId] = useState<string | null>(null);
  const [generatingDecoyFile, setGeneratingDecoyFile] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const lastAttachedSessionRef = useRef<string | null>(null);
  const sessionsRef = useRef<DecoySession[]>([]);
  const eventsRef = useRef<SecurityEvent[]>([]);
  const reportsRef = useRef<ThreatReport[]>([]);
  const inFlightAnalysisRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);
  useEffect(() => {
    eventsRef.current = events;
  }, [events]);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const safeNotify = useCallback(
    async (payload: Parameters<typeof createNotification>[0]) => {
      try {
        await createNotification(payload);
      } catch (err) {
        console.warn('Secondary notification write failed:', err);
      }
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast],
  );

  // Live Firestore subscriptions gated on auth readiness
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setSessions([]);
      setEvents([]);
      setReports([]);
      setNotifications([]);
      setSettings(null);
      setActiveSessionId(null);
      setSelectedSessionId(null);
      setCommandHistory([]);
      setTerminalPaused(false);
      setTerminalEntries(buildWelcomeEntries());
      lastAttachedSessionRef.current = null;
      inFlightAnalysisRef.current.clear();
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setDataError(null);

    const handleErr = (err: Error) => {
      console.error(err);
      setDataError(err.message);
      setDataLoading(false);
    };

    const unsubSessions = subscribeSessions(
      uid,
      (list) => {
        setSessions(list);
        setDataLoading(false);
        setActiveSessionId((prev) => {
          if (prev && list.some((s) => s.sessionId === prev)) return prev;
          const live = list.find((s) => s.status === 'Active' || s.status === 'Monitoring');
          return live?.sessionId || list[0]?.sessionId || null;
        });
      },
      handleErr,
    );
    const unsubEvents = subscribeEvents(uid, setEvents, handleErr);
    const unsubReports = subscribeReports(uid, setReports, handleErr);
    const unsubNotifications = subscribeNotifications(uid, setNotifications, handleErr);
    const unsubSettings = subscribeSettings(uid, setSettings);

    return () => {
      unsubSessions();
      unsubEvents();
      unsubReports();
      unsubNotifications();
      unsubSettings();
    };
  }, [authReady, uid]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.sessionId === activeSessionId) || null,
    [sessions, activeSessionId],
  );

  const activeSessionEvents = useMemo(
    () => (activeSessionId ? events.filter((e) => e.sessionId === activeSessionId) : []),
    [events, activeSessionId],
  );

  // Reset terminal welcome text when switching sessions
  useEffect(() => {
    if (activeSessionId && activeSessionId !== lastAttachedSessionRef.current) {
      lastAttachedSessionRef.current = activeSessionId;
      setTerminalEntries(buildWelcomeEntries(activeSessionId));
      setTerminalPaused(false);
    } else if (!activeSessionId && lastAttachedSessionRef.current) {
      lastAttachedSessionRef.current = null;
      setTerminalEntries(buildWelcomeEntries());
    }
  }, [activeSessionId]);

  const navigate = useCallback((nextPage: AppPage, sessionId?: string | null) => {
    setPage(nextPage);
    if (sessionId !== undefined) {
      setSelectedSessionId(sessionId);
      if (sessionId && nextPage === 'dashboard') {
        setActiveSessionId(sessionId);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setActiveSession = useCallback((sessionId: string) => {
    setActiveSessionId(sessionId);
  }, []);

  const startNewSession = useCallback(
    async (name: string): Promise<string | null> => {
      if (!uid) return null;
      try {
        const cleanName = name.trim() || `Interactive Decoy Session`;
        const sessionId = await createInteractiveDemoBundle({
          ownerUid: uid,
          sessionName: cleanName,
          events: [
            {
              eventType: 'Session Control',
              title: 'Decoy session activated',
              description: `Isolated session "${cleanName}" initialized inside decoy-server.`,
              severity: 'Low',
              source: 'session-manager',
              status: 'Logged',
              detectionRuleIds: [],
              scoreDelta: 0,
              metadata: { simulation: true, action: 'start' },
            },
          ],
          finalThreatScore: 0,
          finalRiskLevel: 'Low',
          createNotification: false,
          simulationType: 'Interactive',
          isDemo: false,
        });
        if (settings?.notifySessions !== false) {
          await safeNotify({
            ownerUid: uid,
            type: 'new_session',
            title: 'New decoy session started',
            description: `${cleanName} (${sessionId}) is now active.`,
            targetPage: 'session-details',
            targetId: sessionId,
          });
        }
        setActiveSessionId(sessionId);
        setTerminalPaused(false);
        pushToast({ kind: 'success', title: 'Decoy session started', description: sessionId });
        return sessionId;
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Unable to start session',
          description: err instanceof Error ? err.message : 'Database error.',
        });
        return null;
      }
    },
    [uid, settings?.notifySessions, pushToast, safeNotify],
  );

  const launchInteractiveDemo = useCallback(async () => {
    if (!uid || demoBusy) return;
    setDemoBusy(true);
    try {
      const stagedEvents: Array<{
        eventType: SecurityEvent['eventType'];
        title: string;
        description: string;
        severity: SecurityEvent['severity'];
        source: string;
        status: SecurityEvent['status'];
        detectionRuleIds: string[];
        scoreDelta: number;
        metadata: Record<string, string | number | boolean>;
      }> = [];
      const runningEvents: SecurityEvent[] = [];

      const picked = DEMO_SCENARIOS.slice(0, 4);
      for (const sc of picked) {
        const evalRes = evaluateSimulatedEvent(
          {
            eventType: sc.eventType,
            command: sc.simulatedCommand,
            isSensitiveFile: sc.id === 'decoy-file',
            requestedSeverity: sc.severity,
          },
          runningEvents,
        );
        const entry = {
          eventType: sc.eventType,
          title: sc.title,
          description: sc.detail,
          severity: evalRes.severity,
          source: 'demo-simulator',
          status: evalRes.status,
          detectionRuleIds: evalRes.matchedRuleIds,
          scoreDelta: evalRes.scoreDelta,
          metadata: {
            command: sc.simulatedCommand,
            scenarioId: sc.id,
            isSimulated: true,
          },
        };
        stagedEvents.push(entry);
        runningEvents.unshift({
          ...entry,
          eventId: `tmp-${runningEvents.length}`,
          ownerUid: uid,
          sessionId: 'tmp',
          timestamp: new Date(),
        });
      }

      const breakdown = calculateSessionScoreBreakdown(runningEvents);
      const sessionId = await createInteractiveDemoBundle({
        ownerUid: uid,
        sessionName: 'Interactive Deception Demo',
        events: stagedEvents,
        finalThreatScore: breakdown.totalScore,
        finalRiskLevel: breakdown.riskLevel,
        createNotification: settings?.notifySessions !== false,
      });

      setActiveSessionId(sessionId);
      setSelectedSessionId(sessionId);
      setTerminalPaused(false);
      setTerminalEntries([
        ...buildWelcomeEntries(sessionId),
        makeEntry('alert', 'Demo scenario loaded: Unusual access, repeated retries, and decoy file inspection logged.', getTerminalPrompt()),
        makeEntry('success', `Deterministic threat score computed: ${breakdown.totalScore}/100 (${breakdown.riskLevel} Risk).`),
      ]);
      pushToast({
        kind: 'success',
        title: 'Interactive demo launched',
        description: `${stagedEvents.length} simulated events recorded · Score ${breakdown.totalScore}/100`,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Demo launch failed',
        description: err instanceof Error ? err.message : 'Unable to initialize demo.',
      });
    } finally {
      setDemoBusy(false);
    }
  }, [uid, demoBusy, settings?.notifySessions, pushToast]);

  const resetDemoSessions = useCallback(async () => {
    if (!uid || demoBusy) return;
    setDemoBusy(true);
    try {
      const demoSessions = sessions.filter((s) => s.isDemo);
      for (const s of demoSessions) {
        const relEvents = events.filter((e) => e.sessionId === s.sessionId).map((e) => e.eventId);
        const relReports = reports.filter((r) => r.sessionId === s.sessionId).map((r) => r.reportId);
        await deleteDecoySessionAndRelated(s.sessionId, relEvents, relReports);
      }
      setVirtualFiles(INITIAL_VIRTUAL_FILES);
      setCommandHistory([]);
      setTerminalEntries(buildWelcomeEntries());
      pushToast({
        kind: 'info',
        title: 'Demo environment reset',
        description: `Removed ${demoSessions.length} simulated demo session${demoSessions.length === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Reset failed',
        description: err instanceof Error ? err.message : 'Unable to reset demo.',
      });
    } finally {
      setDemoBusy(false);
    }
  }, [uid, demoBusy, sessions, events, reports, pushToast]);

  const setSessionStatus = useCallback(
    async (sessionId: string, status: SessionStatus) => {
      if (!uid) return;
      const target = sessions.find((s) => s.sessionId === sessionId);
      if (!target) return;
      if (target.status === 'Completed') {
        pushToast({
          kind: 'warning',
          title: 'Session is completed',
          description: 'Completed sessions are locked for audit integrity. Start a new session to continue.',
        });
        return;
      }
      try {
        await recordSecurityEvent({
          ownerUid: uid,
          sessionId,
          eventType: 'Session Control',
          title: `Session status changed to ${status}`,
          description: `Operator transitioned session ${sessionId} from ${target.status} to ${status}.`,
          severity: status === 'Contained' ? 'Medium' : 'Low',
          source: 'session-manager',
          status: 'Logged',
          detectionRuleIds: [],
          scoreDelta: 0,
          metadata: { previousStatus: target.status, nextStatus: status },
          sessionUpdate: {
            threatScore: target.threatScore,
            riskLevel: target.riskLevel,
            eventCount: target.eventCount + 1,
            status,
          },
        });
        if (status === 'Contained' && settings?.notifySessions !== false) {
          await safeNotify({
            ownerUid: uid,
            type: 'session_contained',
            title: 'Decoy session contained',
            description: `${target.sessionName} (${sessionId}) has been placed in containment.`,
            targetPage: 'session-details',
            targetId: sessionId,
          });
        }
        pushToast({ kind: 'success', title: `Session marked ${status}` });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Status update failed',
          description: err instanceof Error ? err.message : 'Unable to update session.',
        });
      }
    },
    [uid, sessions, settings?.notifySessions, pushToast, safeNotify],
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      try {
        const relEvents = events.filter((e) => e.sessionId === sessionId).map((e) => e.eventId);
        const relReports = reports.filter((r) => r.sessionId === sessionId).map((r) => r.reportId);
        await deleteDecoySessionAndRelated(sessionId, relEvents, relReports);
        if (activeSessionId === sessionId) {
          setActiveSessionId(null);
        }
        if (selectedSessionId === sessionId) {
          setSelectedSessionId(null);
          setPage('sessions');
        }
        pushToast({ kind: 'success', title: 'Session removed', description: sessionId });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Delete failed',
          description: err instanceof Error ? err.message : 'Could not delete session.',
        });
      }
    },
    [events, reports, activeSessionId, selectedSessionId, pushToast],
  );

  const ensureEditableSession = useCallback(async (): Promise<DecoySession | null> => {
    if (!uid) return null;
    const currentActive = sessionsRef.current.find((s) => s.sessionId === activeSessionId) || activeSession;
    if (currentActive) {
      if (currentActive.status === 'Completed') {
        setTerminalEntries((prev) => [
          ...prev,
          makeEntry(
            'system',
            `Session ${currentActive.sessionId} is Completed and locked for audit integrity. Click "New Session" to continue.`,
          ),
        ]);
        pushToast({
          kind: 'warning',
          title: 'Session is completed',
          description: 'Completed sessions cannot accept new events. Start a new session first.',
        });
        return null;
      }
      return currentActive;
    }
    const createdId = await createInteractiveDemoBundle({
      ownerUid: uid,
      sessionName: 'Interactive Terminal Session',
      events: [
        {
          eventType: 'Session Control',
          title: 'Decoy session activated',
          description: 'Isolated interactive terminal session initialized inside decoy-server.',
          severity: 'Low',
          source: 'session-manager',
          status: 'Logged',
          detectionRuleIds: [],
          scoreDelta: 0,
          metadata: { simulation: true, action: 'auto_start' },
        },
      ],
      finalThreatScore: 0,
      finalRiskLevel: 'Low',
      createNotification: false,
      simulationType: 'Interactive',
      isDemo: false,
    });
    setActiveSessionId(createdId);
    return {
      sessionId: createdId,
      ownerUid: uid,
      sessionName: 'Interactive Terminal Session',
      status: 'Active',
      threatScore: 0,
      riskLevel: 'Low',
      eventCount: 1,
      simulationType: 'Interactive',
      isDemo: false,
      startedAt: new Date(),
      lastActivityAt: new Date(),
    };
  }, [uid, activeSessionId, activeSession, pushToast]);

  const runTerminalCommand = useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed || !uid) return;
      if (terminalPaused) {
        setTerminalEntries((prev) => [
          ...prev,
          makeEntry('system', 'Simulation is paused. Click Resume to continue accepting commands.'),
        ]);
        return;
      }

      const prompt = getTerminalPrompt();
      let session: DecoySession | null;
      try {
        session = await ensureEditableSession();
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Unable to initialize session',
          description: err instanceof Error ? err.message : 'Firestore error.',
        });
        return;
      }
      if (!session) return;

      setCommandHistory((prev) => [...prev.slice(-49), trimmed]);

      const parsed = executeSimulatedCommand(trimmed, {
        commandHistory,
        sessionId: session.sessionId,
        sessionStatus: session.status,
        threatScore: session.threatScore,
        virtualFiles,
      });

      if (parsed.clearScreen) {
        setTerminalEntries([makeEntry('system', 'Display cleared. Recorded Firestore events remain intact.')]);
        return;
      }

      setTerminalEntries((prev) => [
        ...prev,
        makeEntry('command', trimmed, prompt),
        ...(parsed.output ? [makeEntry(parsed.kind, parsed.output)] : []),
      ]);

      if (parsed.shouldExit) {
        await setSessionStatus(session.sessionId, 'Completed');
        return;
      }

      if (parsed.eventType) {
        const shouldRecord =
          settings?.recordVerboseCommands !== false ||
          parsed.eventType !== 'Command Execution' ||
          parsed.severity !== 'Low';
        if (shouldRecord) {
          const latestSession =
            sessionsRef.current.find((s) => s.sessionId === session.sessionId) || session;
          const currentEvents = eventsRef.current.filter((e) => e.sessionId === session.sessionId);
          const evalRes = evaluateSimulatedEvent(
            {
              eventType: parsed.eventType,
              command: trimmed,
              isSensitiveFile: parsed.isSensitiveFile,
              requestedSeverity: parsed.severity,
            },
            currentEvents,
          );
          try {
            await recordSecurityEvent({
              ownerUid: uid,
              sessionId: session.sessionId,
              eventType: parsed.eventType,
              title: parsed.eventTitle || 'Terminal activity logged',
              description: parsed.eventDescription || trimmed,
              severity: evalRes.severity,
              source: 'decoy-terminal',
              status: evalRes.status,
              detectionRuleIds: evalRes.matchedRuleIds,
              scoreDelta: evalRes.scoreDelta,
              metadata: {
                command: trimmed.slice(0, 120),
                targetPath: parsed.targetPath || '/home/guest',
                isSimulated: true,
              },
              sessionUpdate: {
                threatScore: evalRes.newTotalScore,
                riskLevel: evalRes.newRiskLevel,
                eventCount: Math.max(latestSession.eventCount, currentEvents.length) + 1,
                status:
                  latestSession.status === 'Contained'
                    ? 'Contained'
                    : evalRes.newTotalScore >= 50
                      ? 'Monitoring'
                      : latestSession.status,
              },
            });
            if (
              (evalRes.severity === 'High' || evalRes.severity === 'Critical') &&
              settings?.notifyHighRisk !== false
            ) {
              await safeNotify({
                ownerUid: uid,
                type: 'high_risk_event',
                title: `${evalRes.severity} risk event detected`,
                description: `${parsed.eventTitle || trimmed} in ${session.sessionId} (Score ${evalRes.newTotalScore}/100).`,
                targetPage: 'session-details',
                targetId: session.sessionId,
              });
            }
          } catch (err) {
            pushToast({
              kind: 'error',
              title: 'Event logging failed',
              description: err instanceof Error ? err.message : 'Firestore write error.',
            });
          }
        }
      }
    },
    [
      uid,
      terminalPaused,
      ensureEditableSession,
      commandHistory,
      virtualFiles,
      settings?.recordVerboseCommands,
      settings?.notifyHighRisk,
      setSessionStatus,
      pushToast,
      safeNotify,
    ],
  );

  const triggerScenario = useCallback(
    async (scenario: DemoScenario) => {
      if (!uid) return;
      if (terminalPaused) {
        pushToast({ kind: 'warning', title: 'Simulation paused', description: 'Resume the terminal to trigger scenarios.' });
        return;
      }
      let session: DecoySession | null;
      try {
        session = await ensureEditableSession();
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Unable to initialize session',
          description: err instanceof Error ? err.message : 'Firestore error.',
        });
        return;
      }
      if (!session) return;

      const latestSession =
        sessionsRef.current.find((s) => s.sessionId === session.sessionId) || session;
      const currentEvents = eventsRef.current.filter((e) => e.sessionId === session.sessionId);
      const evalRes = evaluateSimulatedEvent(
        {
          eventType: scenario.eventType,
          command: scenario.simulatedCommand,
          isSensitiveFile: scenario.id === 'decoy-file',
          requestedSeverity: scenario.severity,
        },
        currentEvents,
      );

      setTerminalEntries((prev) => [
        ...prev,
        makeEntry('command', scenario.simulatedCommand, getTerminalPrompt()),
        makeEntry(
          evalRes.severity === 'Critical' || evalRes.severity === 'High' ? 'alert' : 'output',
          `[SCENARIO: ${scenario.label}]\n${scenario.detail}\nRules triggered: ${evalRes.matchedRuleIds.join(', ') || 'none'} · Score: ${evalRes.newTotalScore}/100 (${evalRes.newRiskLevel})`,
        ),
      ]);

      try {
        await recordSecurityEvent({
          ownerUid: uid,
          sessionId: session.sessionId,
          eventType: scenario.eventType,
          title: scenario.title,
          description: scenario.detail,
          severity: evalRes.severity,
          source: 'scenario-trigger',
          status: evalRes.status,
          detectionRuleIds: evalRes.matchedRuleIds,
          scoreDelta: evalRes.scoreDelta,
          metadata: {
            command: scenario.simulatedCommand,
            scenarioId: scenario.id,
            targetPath: scenario.targetPath || '/home/guest',
            isSimulated: true,
          },
          sessionUpdate: {
            threatScore: evalRes.newTotalScore,
            riskLevel: evalRes.newRiskLevel,
            eventCount: Math.max(latestSession.eventCount, currentEvents.length) + 1,
            status:
              latestSession.status === 'Contained'
                ? 'Contained'
                : evalRes.newTotalScore >= 50
                  ? 'Monitoring'
                  : latestSession.status,
          },
        });
        if (
          (evalRes.severity === 'High' || evalRes.severity === 'Critical') &&
          settings?.notifyHighRisk !== false
        ) {
          await safeNotify({
            ownerUid: uid,
            type: 'high_risk_event',
            title: `${evalRes.severity}: ${scenario.title}`,
            description: `Score updated to ${evalRes.newTotalScore}/100 in ${session.sessionId}.`,
            targetPage: 'session-details',
            targetId: session.sessionId,
          });
        }
        pushToast({
          kind: evalRes.severity === 'Critical' || evalRes.severity === 'High' ? 'warning' : 'info',
          title: scenario.label,
          description: `Logged · Threat score ${evalRes.newTotalScore}/100`,
        });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Failed to record scenario',
          description: err instanceof Error ? err.message : 'Firestore error.',
        });
      }
    },
    [uid, terminalPaused, ensureEditableSession, settings?.notifyHighRisk, pushToast, safeNotify],
  );

  const toggleTerminalPause = useCallback((paused: boolean) => {
    setTerminalPaused(paused);
    setTerminalEntries((prev) => [
      ...prev,
      makeEntry('system', paused ? 'Simulation paused by operator.' : 'Simulation resumed.'),
    ]);
  }, []);

  const clearTerminalBuffer = useCallback(() => {
    setTerminalEntries([makeEntry('system', 'Visible buffer cleared. Stored events remain preserved.')]);
  }, []);

  const resetActiveTerminal = useCallback(async () => {
    setCommandHistory([]);
    setVirtualFiles(INITIAL_VIRTUAL_FILES);
    setTerminalPaused(false);
    setTerminalEntries(buildWelcomeEntries(activeSession?.sessionId));
    if (uid && activeSession && activeSession.status !== 'Completed') {
      try {
        const latestSession =
          sessionsRef.current.find((s) => s.sessionId === activeSession.sessionId) || activeSession;
        const currentEvents = eventsRef.current.filter((e) => e.sessionId === activeSession.sessionId);
        await recordSecurityEvent({
          ownerUid: uid,
          sessionId: activeSession.sessionId,
          eventType: 'Session Control',
          title: 'Simulated terminal reset',
          description: 'Virtual filesystem and terminal buffer reset to baseline state.',
          severity: 'Low',
          source: 'decoy-terminal',
          status: 'Logged',
          detectionRuleIds: [],
          scoreDelta: 0,
          metadata: { action: 'reset' },
          sessionUpdate: {
            threatScore: latestSession.threatScore,
            riskLevel: latestSession.riskLevel,
            eventCount: Math.max(latestSession.eventCount, currentEvents.length) + 1,
          },
        });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Reset log failed',
          description: err instanceof Error ? err.message : 'Unable to log terminal reset event.',
        });
        return;
      }
    }
    pushToast({ kind: 'info', title: 'Terminal reset to baseline' });
  }, [uid, activeSession, pushToast]);

  const analyzeSessionWithGemini = useCallback(
    async (
      sessionId: string,
      options?: { forceRefresh?: boolean },
    ): Promise<ThreatReport | null> => {
      if (!uid || inFlightAnalysisRef.current.has(sessionId)) return null;
      const session = sessionsRef.current.find((s) => s.sessionId === sessionId);
      if (!session) {
        pushToast({ kind: 'error', title: 'Session not found' });
        return null;
      }
      const sessionEvents = eventsRef.current.filter((e) => e.sessionId === sessionId);
      if (sessionEvents.length === 0) {
        pushToast({
          kind: 'warning',
          title: 'No events to analyze',
          description: 'Run terminal commands or trigger a scenario first.',
        });
        return null;
      }

      // Reuse valid existing report when session has not received new non-AI events
      const latestExisting = reportsRef.current.find((r) => r.sessionId === sessionId);
      if (latestExisting && !options?.forceRefresh) {
        const reportTimeMs = (() => {
          const g = latestExisting.generatedAt;
          if (!g) return 0;
          if (g instanceof Date) return g.getTime();
          if (typeof g === 'string') return new Date(g).getTime() || 0;
          if (typeof g === 'object' && 'toDate' in g && typeof g.toDate === 'function') {
            return g.toDate().getTime();
          }
          if (typeof g === 'object' && 'seconds' in g && typeof g.seconds === 'number') {
            return g.seconds * 1000;
          }
          return 0;
        })();
        const hasNewEvents = sessionEvents.some((ev) => {
          if (ev.eventType === 'AI Analysis') return false;
          const t = ev.timestamp;
          let ms = 0;
          if (t instanceof Date) ms = t.getTime();
          else if (typeof t === 'string') ms = new Date(t).getTime() || 0;
          else if (t && typeof t === 'object' && 'toDate' in t && typeof t.toDate === 'function') {
            ms = t.toDate().getTime();
          } else if (t && typeof t === 'object' && 'seconds' in t && typeof t.seconds === 'number') {
            ms = t.seconds * 1000;
          }
          return ms > reportTimeMs;
        });

        if (!hasNewEvents && latestExisting.threatScore === session.threatScore) {
          pushToast({
            kind: 'info',
            title: 'Up-to-date report reused',
            description: 'No new events were recorded since the last analysis.',
          });
          return latestExisting;
        }
      }

      inFlightAnalysisRef.current.add(sessionId);
      setAnalyzingSessionId(sessionId);
      try {
        const result = await requestGeminiSessionAnalysis({
          sessionId: session.sessionId,
          sessionName: session.sessionName,
          threatScore: session.threatScore,
          riskLevel: session.riskLevel,
          events: sessionEvents,
        });
        await saveThreatReport({
          ...result,
          ownerUid: uid,
        });
        const latestSession =
          sessionsRef.current.find((s) => s.sessionId === session.sessionId) || session;
        const currentEvents = eventsRef.current.filter((e) => e.sessionId === session.sessionId);
        await recordSecurityEvent({
          ownerUid: uid,
          sessionId: session.sessionId,
          eventType: 'AI Analysis',
          title: 'Threat analysis report generated',
          description: `Classified as ${result.classification} (${result.riskLevel} risk).`,
          severity: 'Low',
          source: 'analysis-service',
          status: 'Analyzed',
          detectionRuleIds: [],
          scoreDelta: 0,
          metadata: {
            reportId: result.reportId,
            classification: result.classification,
            modelVersion: result.modelVersion,
            ...(result.durationMs ? { durationMs: result.durationMs } : {}),
          },
          sessionUpdate:
            latestSession.status !== 'Completed'
              ? {
                  threatScore: latestSession.threatScore,
                  riskLevel: latestSession.riskLevel,
                  eventCount: Math.max(latestSession.eventCount, currentEvents.length) + 1,
                }
              : undefined,
        });
        if (settings?.notifyReports !== false) {
          await safeNotify({
            ownerUid: uid,
            type: 'analysis_completed',
            title: 'Threat analysis completed',
            description: `${result.classification} report saved for ${session.sessionId}.`,
            targetPage: 'session-details',
            targetId: session.sessionId,
          });
        }
        pushToast({
          kind: 'success',
          title: 'Analysis report generated',
          description: result.durationMs
            ? `${result.classification} · ${(result.durationMs / 1000).toFixed(1)}s`
            : result.classification,
        });
        return {
          ...result,
          ownerUid: uid,
          generatedAt: new Date(result.generatedAt),
        };
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Analysis failed',
          description: err instanceof Error ? err.message : 'Unable to generate report.',
        });
        return null;
      } finally {
        inFlightAnalysisRef.current.delete(sessionId);
        setAnalyzingSessionId((prev) => (prev === sessionId ? null : prev));
      }
    },
    [uid, settings?.notifyReports, pushToast, safeNotify],
  );

  const generateDecoyFileWithGemini = useCallback(
    async (
      fileName: string,
      topic:
        | 'inventory_report'
        | 'maintenance_notes'
        | 'archived_audit_summary'
        | 'system_topology_draft',
    ): Promise<boolean> => {
      if (!uid || generatingDecoyFile) return false;
      setGeneratingDecoyFile(true);
      try {
        const created = await requestGeneratedDecoyFile({ fileName, topic });
        setVirtualFiles((prev) => ({
          ...prev,
          [created.fileName]: {
            name: created.fileName,
            path: `/home/guest/${created.fileName}`,
            type: 'file',
            size: `${Math.max(0.4, created.content.length / 1000).toFixed(1)}K`,
            sensitive: true,
            content: `[SIMULATED DECOY CONTENT — FICTIONAL]\n${created.title}\n\n${created.content}\n\nActivity logged: File access attempt.`,
          },
        }));
        setTerminalEntries((prev) => [
          ...prev,
          makeEntry(
            'success',
            `Fictional decoy file "${created.fileName}" added to virtual sandbox. Try: cat ${created.fileName}`,
          ),
        ]);
        pushToast({
          kind: 'success',
          title: 'Decoy file added',
          description: `${created.fileName} is now available in the virtual filesystem.`,
        });
        return true;
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Decoy generation failed',
          description: err instanceof Error ? err.message : 'Unable to generate decoy file.',
        });
        return false;
      } finally {
        setGeneratingDecoyFile(false);
      }
    },
    [uid, generatingDecoyFile, pushToast],
  );

  const removeReport = useCallback(
    async (reportId: string) => {
      try {
        await deleteThreatReport(reportId);
        pushToast({ kind: 'success', title: 'Report deleted' });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Delete failed',
          description: err instanceof Error ? err.message : 'Could not delete report.',
        });
      }
    },
    [pushToast],
  );

  const markNotificationAsRead = useCallback(async (id: string) => {
    try {
      await markNotificationRead(id);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.notificationId);
    try {
      await markAllNotificationsRead(unreadIds);
    } catch (err) {
      console.error(err);
    }
  }, [notifications]);

  const updateSettings = useCallback(
    async (patch: {
      defaultSimulationMode: DefaultSimulationMode;
      autoAnalyzeHighRisk: boolean;
      recordVerboseCommands: boolean;
      notifyHighRisk: boolean;
      notifySessions: boolean;
      notifyReports: boolean;
    }) => {
      if (!uid) return;
      try {
        await saveSimulationSettings(uid, patch);
        pushToast({ kind: 'success', title: 'Settings saved' });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: 'Save failed',
          description: err instanceof Error ? err.message : 'Unable to update settings.',
        });
      }
    },
    [uid, pushToast],
  );

  return (
    <GhostGridContext.Provider
      value={{
        page,
        selectedSessionId,
        navigate,
        sessions,
        events,
        reports,
        notifications,
        settings,
        dataLoading,
        dataError,
        activeSession,
        activeSessionEvents,
        terminalEntries,
        commandHistory,
        terminalPaused,
        virtualFiles,
        analyzingSessionId,
        generatingDecoyFile,
        demoBusy,
        toasts,
        dismissToast,
        pushToast,
        setActiveSession,
        startNewSession,
        launchInteractiveDemo,
        resetDemoSessions,
        setSessionStatus,
        deleteSession,
        runTerminalCommand,
        triggerScenario,
        toggleTerminalPause,
        clearTerminalBuffer,
        resetActiveTerminal,
        analyzeSessionWithGemini,
        generateDecoyFileWithGemini,
        removeReport,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        updateSettings,
      }}
    >
      {children}
    </GhostGridContext.Provider>
  );
}

export function useGhostGrid(): GhostGridContextValue {
  const ctx = useContext(GhostGridContext);
  if (!ctx) throw new Error('useGhostGrid must be used inside GhostGridProvider');
  return ctx;
}
