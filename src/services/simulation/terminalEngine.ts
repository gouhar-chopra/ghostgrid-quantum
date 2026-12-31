import { DECOY_HOSTNAME, DECOY_USER, INITIAL_VIRTUAL_FILES } from '@/src/constants';
import type { EventType, RiskLevel, VirtualFile } from '@/src/types';

export interface ParsedTerminalResult {
  output: string;
  kind: 'output' | 'system' | 'alert' | 'success';
  clearScreen?: boolean;
  shouldExit?: boolean;
  eventType?: EventType;
  eventTitle?: string;
  eventDescription?: string;
  severity?: RiskLevel;
  isSensitiveFile?: boolean;
  targetPath?: string;
}

export function getTerminalPrompt(): string {
  return `${DECOY_USER}@${DECOY_HOSTNAME}:~$`;
}

/**
 * Strictly allowlisted simulated command parser.
 * Never executes commands through OS shells, eval, or external processes.
 */
export function executeSimulatedCommand(
  rawInput: string,
  context: {
    commandHistory: string[];
    sessionId: string;
    sessionStatus: string;
    threatScore: number;
    virtualFiles: Record<string, VirtualFile>;
  },
): ParsedTerminalResult {
  const sanitized = rawInput.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 160);
  if (!sanitized) {
    return { output: '', kind: 'output' };
  }

  const parts = sanitized.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const arg = parts.slice(1).join(' ').trim();
  const files = context.virtualFiles || INITIAL_VIRTUAL_FILES;

  switch (cmd) {
    case 'help':
      return {
        kind: 'output',
        eventType: 'Command Execution',
        eventTitle: 'Simulated help command executed',
        eventDescription: 'Operator listed available allowlisted sandbox commands.',
        severity: 'Low',
        output: [
          'GHOSTGRID Simulated Shell — Allowlisted Commands:',
          '  help                 Show this list of simulated commands',
          '  ls                   List fictional decoy directories and files',
          '  pwd                  Print simulated working directory',
          '  whoami               Print simulated session identity',
          '  cat <file>           Inspect a fictional decoy file',
          '  history              Display commands entered in this session',
          '  status               Display decoy isolation status',
          '  clear                Clear visible terminal buffer (logs kept)',
          '  exit                 Mark current simulated session as completed',
          '',
          'Note: No real operating system or network access is available.',
        ].join('\n'),
      };

    case 'ls': {
      const topLevel = [
        'documents/',
        'company_records/',
        'backup/',
        'financial_data/',
        ...Object.keys(files).filter((k) => k.endsWith('.txt') && !['maintenance_notes.txt', 'onboarding_guide.txt', 'vendor_registry.txt', 'archive_manifest.txt', 'q4_projection_sim.txt', 'company_records.txt'].includes(k)),
      ];
      const targetKey = arg ? arg.replace(/^\/+/, '') : '';
      if (targetKey && files[targetKey]?.type === 'directory') {
        const children = files[targetKey].children || [];
        return {
          kind: 'output',
          eventType: 'Command Execution',
          eventTitle: `Listed decoy directory ${targetKey}`,
          eventDescription: `Directory enumeration executed on simulated path ${targetKey}.`,
          severity: files[targetKey].sensitive ? 'Medium' : 'Low',
          isSensitiveFile: files[targetKey].sensitive,
          targetPath: files[targetKey].path,
          output: children.join('  '),
        };
      }
      return {
        kind: 'output',
        eventType: 'Command Execution',
        eventTitle: 'Decoy directory listing executed',
        eventDescription: 'Listed top-level fictional directories inside /home/guest.',
        severity: 'Low',
        targetPath: '/home/guest',
        output: topLevel.join('  '),
      };
    }

    case 'pwd':
      return {
        kind: 'output',
        eventType: 'Command Execution',
        eventTitle: 'Working directory inspected',
        eventDescription: 'Simulated pwd command returned /home/guest.',
        severity: 'Low',
        output: '/home/guest',
      };

    case 'whoami':
      return {
        kind: 'output',
        eventType: 'Command Execution',
        eventTitle: 'Simulated identity checked',
        eventDescription: `Session queried simulated user identity (${DECOY_USER}).`,
        severity: 'Low',
        output: DECOY_USER,
      };

    case 'cat': {
      if (!arg) {
        return {
          kind: 'output',
          output: 'Usage: cat <simulated-file>\nTry: cat company_records.txt',
        };
      }
      const normalized = arg.replace(/^(\.\/|~\/|\/home\/guest\/|company_records\/|financial_data\/|backup\/|documents\/)/, '');
      const entry = files[arg] || files[normalized];
      if (!entry || entry.type !== 'file') {
        return {
          kind: 'alert',
          eventType: 'File Access',
          eventTitle: 'Attempted read of unavailable decoy path',
          eventDescription: `Requested fictional file "${normalized.slice(0, 60)}" was not present in decoy filesystem.`,
          severity: 'Medium',
          targetPath: `/home/guest/${normalized.slice(0, 60)}`,
          output: `cat: ${normalized}: No such simulated file`,
        };
      }
      return {
        kind: entry.sensitive ? 'alert' : 'output',
        eventType: 'File Access',
        eventTitle: entry.sensitive ? 'Simulated decoy file access attempt' : 'Read simulated documentation file',
        eventDescription: `Accessed fictional file ${entry.name} (${entry.path}).`,
        severity: entry.sensitive ? 'High' : 'Low',
        isSensitiveFile: entry.sensitive,
        targetPath: entry.path,
        output: entry.content || '[Empty simulated decoy file]',
      };
    }

    case 'history': {
      if (context.commandHistory.length === 0) {
        return { kind: 'output', output: 'No commands recorded in this buffer yet.' };
      }
      const lines = context.commandHistory.slice(-25).map((item, idx) => `  ${idx + 1}  ${item}`);
      return {
        kind: 'output',
        output: lines.join('\n'),
      };
    }

    case 'status':
      return {
        kind: 'success',
        eventType: 'Command Execution',
        eventTitle: 'Decoy isolation status queried',
        eventDescription: `Checked simulated status for session ${context.sessionId}.`,
        severity: 'Low',
        output: [
          `Host Identity : ${DECOY_HOSTNAME} (ISOLATED SANDBOX)`,
          `Session ID    : ${context.sessionId}`,
          `Session State : ${context.sessionStatus}`,
          `Threat Score  : ${context.threatScore} / 100`,
          'Access Mode   : Simulated Environment — No Real System Access',
        ].join('\n'),
      };

    case 'clear':
      return {
        kind: 'system',
        clearScreen: true,
        output: '',
      };

    case 'exit':
      return {
        kind: 'system',
        shouldExit: true,
        eventType: 'Session Control',
        eventTitle: 'Simulated session closed via exit',
        eventDescription: `Operator ended decoy session ${context.sessionId} from terminal.`,
        severity: 'Low',
        output: 'Closing isolated decoy session... Activity archive preserved.',
      };

    default:
      return {
        kind: 'alert',
        eventType: 'Unknown Command',
        eventTitle: 'Unrecognized simulated command entered',
        eventDescription: `Entered unsupported command "${cmd.slice(0, 40)}" inside simulated environment.`,
        severity: 'Medium',
        output: 'Command not recognized in this simulated environment.',
      };
  }
}
