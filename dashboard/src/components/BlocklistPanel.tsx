import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, ShieldAlert, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import type { BlocklistEntry } from '../api';
import { getBlocklist, addBlocklistPattern, deleteBlocklistEntry } from '../api';

export default function BlocklistPanel() {
  const [entries, setEntries] = useState<BlocklistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newPattern, setNewPattern] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string, ok: boolean) => {
    setToast({ msg, ok });
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(null), 3000);
  };

  const fetchEntries = async () => {
    setLoading(true);
    setError(null);
    try {
      setEntries(await getBlocklist());
    } catch {
      setError('Failed to load blocklist. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchEntries(); }, []);

  const handleAdd = async () => {
    const trimmed = newPattern.trim();
    if (!trimmed) { setAddError('Pattern cannot be empty.'); return; }
    setAdding(true);
    setAddError(null);
    try {
      const entry = await addBlocklistPattern(trimmed);
      setEntries(prev => [entry, ...prev]);
      setNewPattern('');
      showToast(`"${trimmed}" added to blocklist.`, true);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })
        ?.response?.data?.message ?? 'Failed to add pattern.';
      setAddError(msg);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (entry: BlocklistEntry) => {
    setDeletingId(entry.id);
    try {
      await deleteBlocklistEntry(entry.id);
      setEntries(prev => prev.filter(e => e.id !== entry.id));
      showToast(`"${entry.pattern}" removed.`, true);
    } catch {
      showToast('Failed to delete entry.', false);
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dt: string | null) => {
    if (!dt) return '—';
    return new Date(dt).toLocaleString();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-500/10 text-red-400">
            <ShieldAlert size={20} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Guillotine Blocklist</h2>
            <p className="text-xs text-slate-400">
              Processes matching these patterns will be killed automatically.
            </p>
          </div>
        </div>
        <button
          onClick={fetchEntries}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-slate-400 hover:text-slate-200
                     bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-all
                     disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Add new pattern */}
      <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 space-y-3">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Add Pattern</p>
        <div className="flex gap-2">
          <input
            type="text"
            value={newPattern}
            onChange={e => { setNewPattern(e.target.value); setAddError(null); }}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            placeholder="e.g. calculator, steam, discord"
            className="flex-1 px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-700
                       text-slate-200 placeholder-slate-500 text-sm outline-none
                       focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 transition-all"
          />
          <button
            onClick={handleAdd}
            disabled={adding}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500
                       text-white text-sm font-medium transition-all disabled:opacity-50
                       shadow-lg shadow-indigo-900/40 cursor-pointer"
          >
            <Plus size={16} />
            {adding ? 'Adding…' : 'Add'}
          </button>
        </div>
        {addError && (
          <p className="text-xs text-red-400 flex items-center gap-1">
            <XCircle size={12} /> {addError}
          </p>
        )}
      </div>

      {/* Entries list */}
      <div className="rounded-xl border border-slate-700/50 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-slate-500 gap-2">
            <RefreshCw size={16} className="animate-spin" /> Loading…
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-40 text-red-400 gap-2">
            <XCircle size={20} />
            <p className="text-sm">{error}</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-slate-500 gap-2">
            <ShieldAlert size={24} className="opacity-40" />
            <p className="text-sm">No patterns in blocklist.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-800/80 text-slate-400 text-xs uppercase tracking-wider">
                <th className="px-4 py-3 text-left font-medium">Pattern</th>
                <th className="px-4 py-3 text-left font-medium">Status</th>
                <th className="px-4 py-3 text-left font-medium">Added</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/40">
              {entries.map(entry => (
                <tr key={entry.id}
                    className="bg-slate-900/40 hover:bg-slate-800/50 transition-colors group">
                  <td className="px-4 py-3">
                    <span className="font-mono text-indigo-300 bg-indigo-500/10 px-2 py-0.5
                                     rounded text-xs border border-indigo-500/20">
                      {entry.pattern}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {entry.is_active ? (
                      <span className="flex items-center gap-1 text-green-400 text-xs">
                        <CheckCircle2 size={12} /> Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-slate-500 text-xs">
                        <XCircle size={12} /> Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-400 tabular-nums">
                    {formatDate(entry.created_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDelete(entry)}
                      disabled={deletingId === entry.id}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400
                                 hover:bg-red-400/10 transition-all opacity-0 group-hover:opacity-100
                                 disabled:opacity-50 cursor-pointer"
                      title="Remove pattern"
                    >
                      <Trash2 size={14} className={deletingId === entry.id ? 'animate-pulse' : ''} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 flex items-center gap-2 px-4 py-3 rounded-xl
                         text-sm font-medium shadow-2xl border transition-all
                         ${toast.ok
                           ? 'bg-green-900/80 border-green-700/50 text-green-300'
                           : 'bg-red-900/80 border-red-700/50 text-red-300'}`}>
          {toast.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
