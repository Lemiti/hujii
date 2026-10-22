import { useState } from 'react';
import {
  Shield,
  Activity,
  LayoutDashboard,
  ChevronRight,
  Circle,
} from 'lucide-react';
import BlocklistPanel from './components/BlocklistPanel';
import TelemetryPanel from './components/TelemetryPanel';
import './App.css';

type Tab = 'blocklist' | 'telemetry';

const NAV_ITEMS: { id: Tab; label: string; icon: React.ReactNode; color: string }[] = [
  {
    id: 'blocklist',
    label: 'Blocklist',
    icon: <Shield size={18} />,
    color: 'text-red-400',
  },
  {
    id: 'telemetry',
    label: 'Telemetry',
    icon: <Activity size={18} />,
    color: 'text-cyan-400',
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('blocklist');

  const now = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="flex h-screen bg-slate-950 overflow-hidden">
      {/* ── Sidebar ─────────────────────────────────────────────────── */}
      <aside className="w-64 flex-shrink-0 flex flex-col border-r border-slate-800
                        bg-slate-900/80 backdrop-blur-sm">
        {/* Logo */}
        <div className="px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center
                            shadow-lg shadow-indigo-900/50">
              <LayoutDashboard size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-100 leading-none">Hujii</h1>
              <p className="text-xs text-slate-500 mt-0.5">Manager Console</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          <p className="px-3 text-xs font-semibold text-slate-600 uppercase tracking-widest mb-2">
            Controls
          </p>
          {NAV_ITEMS.map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg
                             text-sm font-medium transition-all cursor-pointer group
                             ${isActive
                               ? 'bg-slate-800 text-slate-100 shadow-sm'
                               : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'}`}
              >
                <span className="flex items-center gap-3">
                  <span className={isActive ? item.color : 'text-slate-500 group-hover:text-slate-400'}>
                    {item.icon}
                  </span>
                  {item.label}
                </span>
                {isActive
                  ? <ChevronRight size={14} className="text-slate-500" />
                  : null}
              </button>
            );
          })}
        </nav>

        {/* Backend status indicator */}
        <div className="px-6 py-4 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Circle size={6} className="text-green-400 fill-green-400 animate-pulse" />
            <span>Backend · localhost:8080</span>
          </div>
          <p className="text-xs text-slate-600 mt-1">{now}</p>
        </div>
      </aside>

      {/* ── Main Content ─────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex-shrink-0 h-14 px-6 flex items-center justify-between
                           border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-slate-300">
            {NAV_ITEMS.find(n => n.id === activeTab)?.icon}
            <span className="font-semibold text-slate-100">
              {NAV_ITEMS.find(n => n.id === activeTab)?.label}
            </span>
            <ChevronRight size={14} className="text-slate-600" />
            <span className="text-slate-500 text-sm">Overview</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-xs text-slate-500">Live</span>
          </div>
        </header>

        {/* Panel content */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto">
            {activeTab === 'blocklist' && <BlocklistPanel />}
            {activeTab === 'telemetry' && <TelemetryPanel />}
          </div>
        </main>
      </div>
    </div>
  );
}
