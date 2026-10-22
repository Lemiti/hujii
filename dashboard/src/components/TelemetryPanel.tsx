import { useEffect, useState } from 'react';
import { Activity, RefreshCw, Monitor, Terminal, Clock, Cpu } from 'lucide-react';
import type { TelemetryLogRow } from '../api';
import { getTelemetry } from '../api';

export default function TelemetryPanel() {
  const [logs, setLogs] = useState<TelemetryLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      setLogs(await getTelemetry());
    } catch {
      setError('Failed to load telemetry. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, []);

  const filtered = logs.filter(log => {
    if (!filter) return true;
    const q = filter.toLowerCase();
    return (
      log.window_title.toLowerCase().includes(q) ||
      log.executable_name.toLowerCase().includes(q) ||
      (log.device_id ?? '').toLowerCase().includes(q)
    );
  });

  const formatDate = (dt: string) => {
    const d = new Date(dt);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      + ' · '
      + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  // Compute a subtle hue per device_id for visual grouping
  const deviceColor = (id: string | null): string => {
    if (!id) return 'text-slate-500';
    const colors = [
      'text-indigo-400', 'text-cyan-400', 'text-emerald-400',
      'text-violet-400', 'text-amber-400', 'text-pink-400',
    ];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i)) % colors.length;
    return colors[hash];
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
            <Activity size={20} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Activity Telemetry</h2>
            <p className="text-xs text-slate-400">
              Last {logs.length} activity records — newest first.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder="Filter by window, exe, device…"
            className="w-64 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700
                       text-slate-200 placeholder-slate-500 text-sm outline-none
                       focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30 transition-all"
          />
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-slate-400 hover:text-slate-200
                       bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700
                       transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Stats strip */}
      {!loading && !error && logs.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            {
              label: 'Total Records',
              value: logs.length,
              icon: <Activity size={16} />,
              color: 'text-cyan-400',
              bg: 'bg-cyan-500/10',
            },
            {
              label: 'Unique Devices',
              value: new Set(logs.map(l => l.device_id)).size,
              icon: <Cpu size={16} />,
              color: 'text-indigo-400',
              bg: 'bg-indigo-500/10',
            },
            {
              label: 'Unique Executables',
              value: new Set(logs.map(l => l.executable_name)).size,
              icon: <Terminal size={16} />,
              color: 'text-emerald-400',
              bg: 'bg-emerald-500/10',
            },
          ].map(stat => (
            <div key={stat.label}
                 className="flex items-center gap-3 p-3 rounded-xl bg-slate-800/60
                            border border-slate-700/50">
              <div className={`p-1.5 rounded-lg ${stat.bg} ${stat.color}`}>
                {stat.icon}
              </div>
              <div>
                <p className={`text-xl font-bold tabular-nums ${stat.color}`}>{stat.value}</p>
                <p className="text-xs text-slate-500">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-slate-700/50 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-52 text-slate-500 gap-2">
            <RefreshCw size={16} className="animate-spin" /> Loading telemetry…
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-52 text-red-400 gap-2">
            <p className="text-sm">{error}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-52 text-slate-500 gap-2">
            <Activity size={24} className="opacity-40" />
            <p className="text-sm">{filter ? 'No results match your filter.' : 'No telemetry data yet.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-slate-800/80 text-slate-400 text-xs uppercase tracking-wider">
                  <th className="px-4 py-3 text-left font-medium w-12">#</th>
                  <th className="px-4 py-3 text-left font-medium">
                    <span className="flex items-center gap-1.5"><Cpu size={12} /> Device</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    <span className="flex items-center gap-1.5"><Monitor size={12} /> Window Title</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    <span className="flex items-center gap-1.5"><Terminal size={12} /> Executable</span>
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    <span className="flex items-center gap-1.5"><Clock size={12} /> Recorded At</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/40">
                {filtered.map((log, idx) => (
                  <tr key={log.id}
                      className="bg-slate-900/40 hover:bg-slate-800/50 transition-colors">
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums text-xs">
                      {idx + 1}
                    </td>
                    <td className={`px-4 py-2.5 font-mono text-xs ${deviceColor(log.device_id)}`}>
                      {log.device_id
                        ? log.device_id.length > 18
                          ? log.device_id.slice(0, 16) + '…'
                          : log.device_id
                        : <span className="text-slate-600 italic">unknown</span>
                      }
                    </td>
                    <td className="px-4 py-2.5 text-slate-200 max-w-xs truncate" title={log.window_title}>
                      {log.window_title}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs text-emerald-400 bg-emerald-500/10
                                       px-2 py-0.5 rounded border border-emerald-500/20">
                        {log.executable_name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-400 text-xs tabular-nums whitespace-nowrap">
                      {formatDate(log.recorded_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
