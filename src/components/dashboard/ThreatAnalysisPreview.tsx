import { useMemo } from 'react';
import { ArrowRight, FileSearch, ShieldAlert } from 'lucide-react';
import { AI_DISCLAIMER } from '@/src/constants';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { SeverityText } from '@/src/components/common/StatusLabels';
import { toDate } from '@/src/utils/exportUtils';

export function ThreatAnalysisPreview() {
  const {
    reports,
    events,
    activeSession,
    analyzingSessionId,
    analyzeSessionWithGemini,
    navigate,
  } = useGhostGrid();

  const latest = useMemo(() => {
    if (activeSession) {
      const forActive = reports.find((r) => r.sessionId === activeSession.sessionId);
      if (forActive) return forActive;
    }
    return reports[0] || null;
  }, [reports, activeSession]);

  const isStale = useMemo(() => {
    if (!latest) return false;
    const reportMs = toDate(latest.generatedAt)?.getTime() ?? 0;
    return events.some(
      (ev) =>
        ev.sessionId === latest.sessionId &&
        ev.eventType !== 'AI Analysis' &&
        (toDate(ev.timestamp)?.getTime() ?? 0) > reportMs,
    );
  }, [latest, events]);

  const isAnalyzing = Boolean(analyzingSessionId);
  const belongsToOtherSession = Boolean(
    latest && activeSession && latest.sessionId !== activeSession.sessionId,
  );

  return (
    <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E7EDF5]">Threat Analysis Preview</h3>
          <p className="text-[11px] text-[#657386] mt-0.5">
            {latest
              ? `AI-GENERATED ANALYSIS · ${latest.sessionId}${belongsToOtherSession ? ' (latest overall)' : ''}`
              : 'Awaiting first analysis run'}
          </p>
        </div>
        {latest ? <SeverityText severity={latest.riskLevel} /> : <FileSearch className="w-4 h-4 text-[#657386]" />}
      </div>

      {latest ? (
        <>
          {isStale && (
            <p className="text-[11px] text-[#F5A623] bg-[#F5A623]/10 border border-[#F5A623]/30 rounded px-2.5 py-1.5">
              New events were recorded after this report was generated. Re-analyze to update.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 py-2.5 border-y border-[#263345] text-xs">
            <div>
              <p className="text-[#657386] text-[11px]">Threat Category</p>
              <p className="text-[#E7EDF5] font-medium mt-0.5">{latest.classification}</p>
            </div>
            <div>
              <p className="text-[#657386] text-[11px]">Deterministic Score</p>
              <p className="font-mono text-[#E7EDF5] font-semibold mt-0.5 tabular-nums">
                {latest.threatScore} / 100
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] text-[#657386]">Incident Summary</p>
            <p className="text-xs text-[#8996A8] leading-relaxed line-clamp-3">{latest.summary}</p>
          </div>

          {latest.recommendations[0] && (
            <div className="space-y-1">
              <p className="text-[11px] text-[#657386]">Primary Defensive Recommendation</p>
              <p className="text-xs text-[#E7EDF5] leading-relaxed">
                {latest.recommendations[0]}
              </p>
            </div>
          )}

          <p className="text-[10.5px] text-[#657386] leading-snug">{AI_DISCLAIMER}</p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate('session-details', latest.sessionId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#3B82F6] hover:bg-[#2563eb] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Review Incident Details
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            {activeSession && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() =>
                  void analyzeSessionWithGemini(activeSession.sessionId, {
                    forceRefresh: !belongsToOtherSession && isStale,
                  })
                }
                className="px-3.5 py-2 text-xs font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] text-[#E7EDF5] rounded-md disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isAnalyzing
                  ? 'Analyzing...'
                  : belongsToOtherSession
                    ? 'Analyze Active Session'
                    : isStale
                      ? 'Re-analyze Session'
                      : 'Verify Analysis'}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="py-5 space-y-3">
          <div className="flex items-start gap-2.5 text-xs text-[#8996A8]">
            <ShieldAlert className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Generate a structured incident summary from your active session's recorded decoy events.
            </p>
          </div>
          <button
            type="button"
            disabled={!activeSession || isAnalyzing}
            onClick={() => activeSession && void analyzeSessionWithGemini(activeSession.sessionId)}
            className="w-full px-4 py-2 text-xs font-medium bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-45 text-[#0B0F16] rounded-md transition-colors cursor-pointer"
          >
            {isAnalyzing ? 'Analyzing Session...' : 'Analyze Session with Gemini'}
          </button>
        </div>
      )}
    </div>
  );
}
