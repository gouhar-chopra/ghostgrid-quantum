import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity } from 'lucide-react';
import type { SecurityEvent } from '@/src/types';
import { toDate } from '@/src/utils/exportUtils';

export function ThreatFrequencyChart({ events }: { events: SecurityEvent[] }) {
  const { chartData, totalBucketCount, shownEventsCount } = useMemo(() => {
    if (events.length === 0) {
      return { chartData: [], totalBucketCount: 0, shownEventsCount: 0 };
    }

    const withDates = events
      .map((ev) => ({ ev, date: toDate(ev.timestamp) }))
      .filter((item): item is { ev: SecurityEvent; date: Date } => item.date !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    if (withDates.length === 0) {
      return { chartData: [], totalBucketCount: 0, shownEventsCount: 0 };
    }

    const spanMs =
      withDates[withDates.length - 1].date.getTime() - withDates[0].date.getTime();
    const bucketMs = spanMs < 30 * 60_000 ? 60_000 : 5 * 60_000;

    const buckets = new Map<
      number,
      {
        label: string;
        total: number;
        highRisk: number;
        fileAccess: number;
        authAnomalies: number;
      }
    >();

    for (const { ev, date } of withDates) {
      const key = Math.floor(date.getTime() / bucketMs) * bucketMs;
      const bucketDate = new Date(key);
      const label = bucketDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const current = buckets.get(key) || {
        label,
        total: 0,
        highRisk: 0,
        fileAccess: 0,
        authAnomalies: 0,
      };
      current.total += 1;
      if (ev.severity === 'High' || ev.severity === 'Critical') {
        current.highRisk += 1;
      }
      if (ev.eventType === 'File Access') {
        current.fileAccess += 1;
      }
      if (ev.eventType === 'Authentication Anomaly') {
        current.authAnomalies += 1;
      }
      buckets.set(key, current);
    }

    const allBuckets = Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
    const sliced = allBuckets.slice(-14);
    const shownCount = sliced.reduce((sum, b) => sum + b.total, 0);

    return {
      chartData: sliced,
      totalBucketCount: allBuckets.length,
      shownEventsCount: shownCount,
    };
  }, [events]);

  return (
    <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-4 flex flex-col min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E7EDF5]">Threat Frequency</h3>
          <p className="text-xs text-[#657386]">
            {chartData.length > 0
              ? totalBucketCount > 14
                ? `Latest 14 time buckets (${shownEventsCount} of ${events.length} events)`
                : `${shownEventsCount} event${shownEventsCount === 1 ? '' : 's'} from recorded Firestore telemetry`
              : 'Simulated event cadence from recorded Firestore telemetry'}
          </p>
        </div>
        <Activity className="w-4 h-4 text-[#20C997] shrink-0" />
      </div>

      {chartData.length === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-center border border-dashed border-[#263345] rounded-md px-4">
          <p className="text-xs font-medium text-[#8996A8]">No event data recorded yet</p>
          <p className="text-[11px] text-[#657386] mt-1">
            Run commands or launch the interactive demo to populate live frequency curves.
          </p>
        </div>
      ) : (
        <div className="h-[220px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#263345" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#657386', fontSize: 11 }}
                axisLine={{ stroke: '#263345' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#657386', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#101722',
                  borderColor: '#263345',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#E7EDF5',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, color: '#8996A8', paddingTop: 6 }} />
              <Line
                type="monotone"
                dataKey="total"
                name="Total Events"
                stroke="#3B82F6"
                strokeWidth={2}
                dot={{ r: 3, fill: '#3B82F6' }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="highRisk"
                name="High/Critical"
                stroke="#EF6464"
                strokeWidth={2}
                dot={{ r: 3, fill: '#EF6464' }}
              />
              <Line
                type="monotone"
                dataKey="fileAccess"
                name="File Access"
                stroke="#F5A623"
                strokeWidth={1.75}
                dot={{ r: 2.5, fill: '#F5A623' }}
              />
              <Line
                type="monotone"
                dataKey="authAnomalies"
                name="Auth Anomalies"
                stroke="#20C997"
                strokeWidth={1.75}
                dot={{ r: 2.5, fill: '#20C997' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
