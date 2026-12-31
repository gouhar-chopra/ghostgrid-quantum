import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AI_DISCLAIMER, APP_NAME, APP_SUBTITLE } from '@/src/constants';
import type {
  DecoySession,
  FirestoreTimestampLike,
  SecurityEvent,
  TerminalEntry,
  ThreatReport,
} from '@/src/types';

export function toDate(value: FirestoreTimestampLike): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  return null;
}

export function formatTimestampIso(value: FirestoreTimestampLike): string {
  const d = toDate(value);
  return d ? d.toISOString() : new Date().toISOString();
}

export function formatDateTime(value: FirestoreTimestampLike): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatShortTime(value: FirestoreTimestampLike): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTime(value: FirestoreTimestampLike): string {
  const d = toDate(value);
  if (!d) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

// Neutralize CSV formula injection (=, +, -, @, tab, CR)
function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportEventsToCsv(events: SecurityEvent[], filename = 'ghostgrid-activity-logs.csv'): void {
  const headers = [
    'Timestamp',
    'Event ID',
    'Session ID',
    'Category',
    'Title',
    'Description',
    'Severity',
    'Source',
    'Status',
    'Detection Rules',
    'Score Delta',
  ];
  const rows = events.map((e) => [
    formatTimestampIso(e.timestamp),
    e.eventId,
    e.sessionId,
    e.eventType,
    e.title,
    e.description,
    e.severity,
    e.source,
    e.status,
    e.detectionRuleIds.join('; '),
    e.scoreDelta,
  ]);
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;');
}

export function exportTerminalLogDump(
  session: DecoySession | null,
  entries: TerminalEntry[],
  events: SecurityEvent[],
): void {
  const header = [
    `=== ${APP_NAME} — ${APP_SUBTITLE} ===`,
    'SIMULATED ENVIRONMENT — NO REAL SYSTEM ACCESS',
    `Exported At : ${new Date().toISOString()}`,
    `Session ID  : ${session?.sessionId || 'none'}`,
    `Session Name: ${session?.sessionName || 'none'}`,
    `Risk Level  : ${session?.riskLevel || 'Low'} (Score ${session?.threatScore ?? 0}/100)`,
    '',
    '--- TERMINAL BUFFER ---',
  ];
  const bufferLines = entries.map((e) => `[${e.timestamp}] ${e.prompt ? `${e.prompt} ` : ''}${e.text}`);
  const eventLines = [
    '',
    '--- RECORDED FIRESTORE SECURITY EVENTS ---',
    ...events.map(
      (ev) =>
        `[${formatTimestampIso(ev.timestamp)}] [${ev.severity}] ${ev.eventId} | ${ev.eventType} | ${ev.title} — ${ev.description} (rules: ${ev.detectionRuleIds.join(',') || 'none'})`,
    ),
  ];
  triggerDownload(
    [...header, ...bufferLines, ...eventLines].join('\n'),
    `ghostgrid-log-${session?.sessionId || 'session'}.txt`,
    'text/plain;charset=utf-8;',
  );
}

export function exportSecurityReportPdf(options: {
  reportTitle: string;
  scopeLabel: string;
  sessions: DecoySession[];
  events: SecurityEvent[];
  aiReports: ThreatReport[];
}): void {
  const docPdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();

  // Header band
  docPdf.setFillColor(11, 15, 22);
  docPdf.rect(0, 0, pageWidth, 86, 'F');
  docPdf.setTextColor(32, 201, 151);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('GHOSTGRID  |  THE ROGUE-AI DECOY ROOM', 40, 32);

  docPdf.setTextColor(231, 237, 245);
  docPdf.setFontSize(18);
  docPdf.text(options.reportTitle, 40, 56);

  docPdf.setTextColor(137, 150, 168);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9);
  docPdf.text(
    `Scope: ${options.scopeLabel}   |   Generated: ${new Date().toUTCString()}   |   SIMULATED ENVIRONMENT DATA`,
    40,
    74,
  );

  // Summary metrics
  const highRiskCount = options.events.filter(
    (e) => e.severity === 'High' || e.severity === 'Critical',
  ).length;
  const avgScore =
    options.sessions.length > 0
      ? Math.round(options.sessions.reduce((sum, s) => sum + s.threatScore, 0) / options.sessions.length)
      : 0;

  autoTable(docPdf, {
    startY: 106,
    head: [['Sessions Included', 'Total Events Logged', 'High / Critical Events', 'Avg Threat Score', 'AI Reports']],
    body: [[
      String(options.sessions.length),
      String(options.events.length),
      String(highRiskCount),
      `${avgScore} / 100`,
      String(options.aiReports.length),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [21, 30, 43], textColor: [231, 237, 245], fontSize: 9 },
    bodyStyles: { fontSize: 10, textColor: [20, 28, 38] },
  });

  // Event table
  let nextY = (docPdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;
  nextY += 22;
  docPdf.setTextColor(15, 23, 42);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text('Recorded Security Events', 40, nextY);

  autoTable(docPdf, {
    startY: nextY + 8,
    head: [['Timestamp', 'Session ID', 'Category', 'Severity', 'Description']],
    body:
      options.events.length > 0
        ? options.events.slice(0, 40).map((e) => [
            formatDateTime(e.timestamp),
            e.sessionId,
            e.eventType,
            e.severity,
            e.title,
          ])
        : [['—', '—', '—', '—', 'No recorded events for this selection.']],
    theme: 'striped',
    headStyles: { fillColor: [27, 38, 53], textColor: [231, 237, 245], fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    columnStyles: { 4: { cellWidth: 190 } },
  });

  // Latest AI Analysis summary if present
  if (options.aiReports.length > 0) {
    const latest = options.aiReports[0];
    let aiY = (docPdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300;
    if (aiY > 640) {
      docPdf.addPage();
      aiY = 48;
    } else {
      aiY += 24;
    }
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(12);
    docPdf.text('AI-Generated Threat Analysis Summary', 40, aiY);
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(9.5);
    docPdf.setTextColor(51, 65, 85);
    docPdf.text(`${latest.title} (${latest.classification} — ${latest.riskLevel} Risk, Score ${latest.threatScore}/100)`, 40, aiY + 16);
    const wrappedSummary = docPdf.splitTextToSize(latest.summary, pageWidth - 80);
    docPdf.text(wrappedSummary, 40, aiY + 32);

    const recY = aiY + 38 + wrappedSummary.length * 12;
    docPdf.setFont('helvetica', 'bold');
    docPdf.text('Recommended Defensive Actions:', 40, recY);
    docPdf.setFont('helvetica', 'normal');
    const recs = latest.recommendations.slice(0, 6).map((r) => `• ${r}`).join('\n');
    docPdf.text(docPdf.splitTextToSize(recs, pageWidth - 80), 40, recY + 14);
  }

  // Footer disclaimer
  const pageCount = docPdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    docPdf.setPage(i);
    docPdf.setFontSize(8);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text(AI_DISCLAIMER, 40, docPdf.internal.pageSize.getHeight() - 26);
    docPdf.text(
      `Page ${i} of ${pageCount}`,
      pageWidth - 90,
      docPdf.internal.pageSize.getHeight() - 26,
    );
  }

  const safeSlug = options.reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  docPdf.save(`ghostgrid-report-${safeSlug}.pdf`);
}
