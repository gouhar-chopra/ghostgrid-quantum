import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Download,
  Eraser,
  FilePlus2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal as TerminalIcon,
} from 'lucide-react';
import {
  DECOY_HOSTNAME,
  DEMO_SCENARIOS,
  SIMULATED_BANNER_TEXT,
} from '@/src/constants';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { getTerminalPrompt } from '@/src/services/simulation/terminalEngine';
import { exportTerminalLogDump } from '@/src/utils/exportUtils';

const QUICK_COMMANDS = ['ls', 'pwd', 'whoami', 'cat company_records.txt', 'status', 'help'];

export function DecoyTerminal() {
  const {
    activeSession,
    activeSessionEvents,
    terminalEntries,
    commandHistory,
    terminalPaused,
    generatingDecoyFile,
    runTerminalCommand,
    triggerScenario,
    toggleTerminalPause,
    clearTerminalBuffer,
    resetActiveTerminal,
    generateDecoyFileWithGemini,
    pushToast,
  } = useGhostGrid();

  const [input, setInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [showDecoyBuilder, setShowDecoyBuilder] = useState(false);
  const [decoyFileName, setDecoyFileName] = useState('asset_inventory_sim.txt');
  const [decoyTopic, setDecoyTopic] = useState<
    'inventory_report' | 'maintenance_notes' | 'archived_audit_summary' | 'system_topology_draft'
  >('inventory_report');

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [terminalEntries]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cmd = input;
    setInput('');
    setHistoryIndex(null);
    await runTerminalCommand(cmd);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIdx =
        historyIndex === null ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setInput(commandHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === null) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx >= commandHistory.length) {
        setHistoryIndex(null);
        setInput('');
      } else {
        setHistoryIndex(nextIdx);
        setInput(commandHistory[nextIdx]);
      }
    }
  };

  const handleDumpLog = () => {
    exportTerminalLogDump(activeSession, terminalEntries, activeSessionEvents);
    pushToast({
      kind: 'success',
      title: 'Session log exported',
      description: `Downloaded buffer and ${activeSessionEvents.length} recorded events.`,
    });
  };

  const handleGenerateDecoy = async (e: FormEvent) => {
    e.preventDefault();
    const safeName = decoyFileName.trim().replace(/[^a-zA-Z0-9_\-\.]/g, '');
    if (safeName.length < 3) {
      pushToast({ kind: 'warning', title: 'Enter a valid filename (e.g. inventory_sim.txt)' });
      return;
    }
    const ok = await generateDecoyFileWithGemini(safeName, decoyTopic);
    if (ok) {
      setShowDecoyBuilder(false);
    }
  };

  const isCompleted = activeSession?.status === 'Completed';
  const inputLocked = terminalPaused || isCompleted;

  const connectionLabel = terminalPaused
    ? 'PAUSED'
    : isCompleted
      ? 'CLOSED'
      : activeSession
        ? 'CONNECTED'
        : 'STANDBY';

  const connectionColor = terminalPaused
    ? 'text-[#F5A623]'
    : isCompleted
      ? 'text-[#657386]'
      : activeSession
        ? 'text-[#20C997]'
        : 'text-[#3B82F6]';

  return (
    <section
      aria-label="Simulated decoy terminal"
      className="flex flex-col bg-[#151E2B] border border-[#263345] rounded-lg overflow-hidden h-full min-h-[540px]"
    >
      {/* Window Header */}
      <div className="px-4 py-2.5 bg-[#101722] border-b border-[#263345] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EF6464]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#20C997]/80" />
          </div>
          <div className="flex items-center gap-2 min-w-0 text-xs font-mono">
            <TerminalIcon className="w-3.5 h-3.5 text-[#20C997] shrink-0" />
            <span className="text-[#E7EDF5] truncate">{DECOY_HOSTNAME}</span>
            <span className="text-[#657386]">·</span>
            <span className="text-[#8996A8] truncate">
              {activeSession ? activeSession.sessionId : 'no-session'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className={`font-mono text-[11px] font-medium whitespace-nowrap ${connectionColor}`}>
            {connectionLabel}
          </span>
        </div>
      </div>

      {/* Permanent Simulation Banner */}
      <div className="px-4 py-1.5 bg-[#0B0F16] border-b border-[#263345] flex items-center justify-between gap-2 text-[11px] font-mono text-[#F5A623]">
        <div className="flex items-center gap-2 truncate">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{SIMULATED_BANNER_TEXT}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowDecoyBuilder((v) => !v)}
          className="text-[11px] font-sans font-medium text-[#8996A8] hover:text-[#E7EDF5] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-3 h-3" />
          Add Decoy File
        </button>
      </div>

      {/* Optional Decoy File Generator Drawer */}
      {showDecoyBuilder && (
        <form
          onSubmit={handleGenerateDecoy}
          className="px-4 py-3 bg-[#101722] border-b border-[#263345] flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[140px]">
            <label className="block text-[11px] text-[#8996A8] mb-1">Filename</label>
            <input
              type="text"
              value={decoyFileName}
              onChange={(e) => setDecoyFileName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0B0F16] border border-[#263345] rounded text-[#E7EDF5] focus:outline-none focus:border-[#20C997]"
            />
          </div>
          <div className="flex-1 min-w-[150px]">
            <label className="block text-[11px] text-[#8996A8] mb-1">Fictional Content Type</label>
            <select
              value={decoyTopic}
              onChange={(e) =>
                setDecoyTopic(
                  e.target.value as
                    | 'inventory_report'
                    | 'maintenance_notes'
                    | 'archived_audit_summary'
                    | 'system_topology_draft',
                )
              }
              className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F16] border border-[#263345] rounded text-[#E7EDF5] focus:outline-none focus:border-[#20C997]"
            >
              <option value="inventory_report">Inventory Report</option>
              <option value="maintenance_notes">Maintenance Notes</option>
              <option value="archived_audit_summary">Archived Audit Summary</option>
              <option value="system_topology_draft">System Topology Draft</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={generatingDecoyFile}
            className="px-3 py-1.5 text-xs font-medium bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            {generatingDecoyFile ? 'Generating...' : 'Create Decoy File'}
          </button>
        </form>
      )}

      {/* Control Toolbar */}
      <div className="px-3 py-2 bg-[#101722] border-b border-[#263345] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {terminalPaused ? (
            <button
              type="button"
              onClick={() => toggleTerminalPause(false)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#20C997]/15 text-[#20C997] hover:bg-[#20C997]/25 border border-[#20C997]/40 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggleTerminalPause(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1B2635] text-[#E7EDF5] hover:bg-[#263345] border border-[#263345] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-3 h-3" />
              Pause
            </button>
          )}
          <button
            type="button"
            onClick={() => void resetActiveTerminal()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1B2635] text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#263345] border border-[#263345] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={clearTerminalBuffer}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1B2635] text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#263345] border border-[#263345] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eraser className="w-3 h-3" />
            Clear
          </button>
          <button
            type="button"
            onClick={handleDumpLog}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1B2635] text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#263345] border border-[#263345] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3 h-3" />
            Dump Log
          </button>
        </div>

        <span className="font-mono text-[11px] text-[#657386] tabular-nums whitespace-nowrap">
          {activeSessionEvents.length} events logged
        </span>
      </div>

      {/* Black Monospace Terminal Output */}
      <div
        ref={scrollRef}
        onClick={() => inputRef.current?.focus()}
        className="flex-1 bg-[#06090E] p-4 font-mono text-[12.5px] leading-relaxed overflow-y-auto min-h-[300px] max-h-[460px] cursor-text space-y-2"
      >
        {terminalEntries.map((entry) => {
          if (entry.kind === 'command') {
            return (
              <div key={entry.id} className="flex flex-wrap gap-x-2">
                <span className="text-[#20C997] select-none shrink-0">{entry.prompt}</span>
                <span className="text-[#E7EDF5] break-all">{entry.text}</span>
              </div>
            );
          }
          if (entry.kind === 'system') {
            return (
              <pre
                key={entry.id}
                className="text-[#8996A8] whitespace-pre-wrap break-words font-mono"
              >
                {entry.text}
              </pre>
            );
          }
          if (entry.kind === 'alert') {
            return (
              <pre
                key={entry.id}
                className="text-[#F5A623] whitespace-pre-wrap break-words font-mono"
              >
                {entry.text}
              </pre>
            );
          }
          if (entry.kind === 'success') {
            return (
              <pre
                key={entry.id}
                className="text-[#20C997] whitespace-pre-wrap break-words font-mono"
              >
                {entry.text}
              </pre>
            );
          }
          return (
            <pre
              key={entry.id}
              className="text-[#E7EDF5]/90 whitespace-pre-wrap break-words font-mono"
            >
              {entry.text}
            </pre>
          );
        })}

        {/* Active Prompt Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
          <span className="text-[#20C997] select-none shrink-0">{getTerminalPrompt()}</span>
          <div className="relative flex-1 flex items-center min-w-0">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={inputLocked}
              spellCheck={false}
              autoComplete="off"
              aria-label="Simulated terminal command input"
              placeholder={
                isCompleted
                  ? 'Session completed — start a new session to run commands'
                  : terminalPaused
                    ? 'Paused...'
                    : 'Enter allowlisted command (e.g. help)'
              }
              className="w-full bg-transparent text-[#E7EDF5] placeholder:text-[#445163] focus:outline-none font-mono text-[12.5px] caret-[#20C997]"
            />
            {!input && !inputLocked && <span className="terminal-cursor pointer-events-none" />}
          </div>
        </form>
      </div>

      {/* Quick Commands + Suspicious Activity Scenarios */}
      <div className="px-4 py-3 bg-[#101722] border-t border-[#263345] space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#657386] mr-1">Commands:</span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={inputLocked}
              onClick={() => void runTerminalCommand(cmd)}
              className="px-2 py-1 font-mono text-[11px] bg-[#0B0F16] hover:bg-[#1B2635] border border-[#263345] rounded text-[#8996A8] hover:text-[#E7EDF5] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              {cmd}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#657386] mr-1">Simulate Event:</span>
          {DEMO_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              disabled={inputLocked}
              onClick={() => void triggerScenario(sc)}
              title={sc.description}
              className={`px-2.5 py-1 text-[11px] font-medium rounded border disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap ${
                sc.severity === 'Critical'
                  ? 'bg-[#EF6464]/10 border-[#EF6464]/35 text-[#EF6464] hover:bg-[#EF6464]/20'
                  : sc.severity === 'High'
                    ? 'bg-[#F5A623]/10 border-[#F5A623]/35 text-[#F5A623] hover:bg-[#F5A623]/20'
                    : 'bg-[#3B82F6]/10 border-[#3B82F6]/35 text-[#3B82F6] hover:bg-[#3B82F6]/20'
              }`}
            >
              {sc.shortLabel}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
