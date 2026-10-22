import axios from 'axios';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface BlocklistEntry {
  id: string;
  pattern: string;
  is_active: boolean;
  created_at: string | null;
}

export interface TelemetryLogRow {
  id: number;
  device_id: string | null;
  window_title: string;
  executable_name: string;
  recorded_at: string;
}

// ── Axios Instance ────────────────────────────────────────────────────────────

const api = axios.create({
  baseURL: 'http://localhost:8080/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10_000,
});

// ── Blocklist API ─────────────────────────────────────────────────────────────

export async function getBlocklist(): Promise<BlocklistEntry[]> {
  const { data } = await api.get<BlocklistEntry[]>('/blocklist/entries');
  return data;
}

export async function addBlocklistPattern(pattern: string): Promise<BlocklistEntry> {
  const { data } = await api.post<BlocklistEntry>('/blocklist/entries', { pattern });
  return data;
}

export async function deleteBlocklistEntry(id: string): Promise<void> {
  await api.delete(`/blocklist/entries/${id}`);
}

// ── Telemetry API ─────────────────────────────────────────────────────────────

export async function getTelemetry(): Promise<TelemetryLogRow[]> {
  const { data } = await api.get<TelemetryLogRow[]>('/telemetry');
  return data;
}
