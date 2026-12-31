import type { Timestamp } from 'firebase/firestore';

export type SessionStatus = 'Active' | 'Monitoring' | 'Contained' | 'Completed';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type SimulationType = 'Interactive' | 'Demo' | 'Automated';
export type DefaultSimulationMode = 'Interactive' | 'Guided Demo' | 'Automated';

export type EventType =
  | 'Command Execution'
  | 'File Access'
  | 'Authentication Anomaly'
  | 'Unknown Command'
  | 'Automated Pattern'
  | 'Session Control'
  | 'Threat Classification'
  | 'AI Analysis';

export type EventStatus = 'Logged' | 'Flagged' | 'Analyzed';

export type ThreatClassification =
  | 'No Suspicious Activity Detected'
  | 'Suspicious Access Behavior'
  | 'Unusual File Access'
  | 'Repeated Authentication Anomalies'
  | 'Automated Activity Pattern'
  | 'Unusual Command Sequence'
  | 'Other Suspicious Activity';

export type NotificationType =
  | 'high_risk_event'
  | 'new_session'
  | 'session_contained'
  | 'analysis_completed'
  | 'report_generated'
  | 'simulation_error';

export type AppPage =
  | 'dashboard'
  | 'sessions'
  | 'session-details'
  | 'logs'
  | 'intelligence'
  | 'reports'
  | 'health'
  | 'settings';

export type FirestoreTimestampLike = Timestamp | Date | { seconds: number; nanoseconds?: number } | string | null;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'analyst';
  createdAt: FirestoreTimestampLike;
  lastLoginAt: FirestoreTimestampLike;
}

export interface DecoySession {
  sessionId: string;
  ownerUid: string;
  sessionName: string;
  status: SessionStatus;
  threatScore: number;
  riskLevel: RiskLevel;
  eventCount: number;
  simulationType: SimulationType;
  isDemo: boolean;
  startedAt: FirestoreTimestampLike;
  lastActivityAt: FirestoreTimestampLike;
}

export interface SecurityEvent {
  eventId: string;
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
  timestamp: FirestoreTimestampLike;
  metadata: Record<string, string | number | boolean>;
}

export interface ThreatReport {
  reportId: string;
  ownerUid: string;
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
  generatedAt: FirestoreTimestampLike;
  isSimulated: boolean;
}

export interface SimulationSettings {
  ownerUid: string;
  defaultSimulationMode: DefaultSimulationMode;
  autoAnalyzeHighRisk: boolean;
  recordVerboseCommands: boolean;
  notifyHighRisk: boolean;
  notifySessions: boolean;
  notifyReports: boolean;
  updatedAt: FirestoreTimestampLike;
}

export interface NotificationItem {
  notificationId: string;
  ownerUid: string;
  type: NotificationType;
  title: string;
  description: string;
  read: boolean;
  targetPage: AppPage;
  targetId: string;
  createdAt: FirestoreTimestampLike;
}

export interface DetectionRule {
  id: string;
  name: string;
  condition: string;
  severity: RiskLevel;
  weight: number;
  maxOccurrencesScored: number;
  description: string;
}

export interface ScoreFactor {
  ruleId: string;
  ruleName: string;
  severity: RiskLevel;
  occurrences: number;
  pointsContributed: number;
}

export interface VirtualFile {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: string;
  sensitive: boolean;
  content?: string;
  children?: string[];
}

export interface TerminalEntry {
  id: string;
  kind: 'command' | 'output' | 'system' | 'alert' | 'success';
  prompt?: string;
  text: string;
  timestamp: string;
}

export interface DemoScenario {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  simulatedCommand: string;
  eventType: EventType;
  title: string;
  detail: string;
  severity: RiskLevel;
  targetPath?: string;
}

export interface HealthStatus {
  status: 'ok' | 'error';
  version: string;
  uptimeSeconds: number;
  geminiConfigured: boolean;
  model: string;
  checkedAt: string;
}

export interface GeminiCheckResult {
  ok: boolean;
  configured?: boolean;
  model?: string;
  latencyMs?: number;
  error?: string;
  errorCode?: string;
  checkedAt: string;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
