import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type FormEvent } from "react";
import logo from "../src-tauri/icons/128x128.png";
import "./App.css";

type Status = {
  enrolled: boolean;
  state: string;
  server: string;
  last_sync: string | null;
  queued: number;
  update: string | null;
};

/** Pre-filled for the hosted service; can still be changed for local testing. */
const DEFAULT_SERVER = "https://hujii-backend.onrender.com";

const COLLECTED = [
  "The application and window title in front, every 30 seconds while you are active",
  "Screenshots of your main screen: about every 5 minutes, when a manager asks, and when a blocked app or website is opened",
  "Active and idle time, and how many key presses and clicks (never which keys)",
  "This computer's name and operating system",
];

const STATES: Record<string, { label: string; tone: string }> = {
  monitoring: { label: "Monitoring is on", tone: "ok" },
  offline: { label: "Server unreachable. Activity is kept and sent later.", tone: "warn" },
  paused: { label: "Paused: the company account is suspended", tone: "warn" },
  removed: { label: "This computer was removed", tone: "warn" },
};

function Setup({ removed }: { removed: boolean }) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await invoke("enroll", { server: form.get("server"), code: form.get("code"), accepted });
    } catch (message) {
      setError(String(message));
    }
    setBusy(false);
  }

  return (
    <>
      <img className="logo" src={logo} alt="" />
      <h1>Set up this work computer</h1>
      {removed && <p className="error">This computer was removed from the company. Enter a new code to enroll it again.</p>}
      <p>Once enrolled, your employer can see:</p>
      <ul>
        {COLLECTED.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p>Websites your employer has blocked have their tab closed. Blocked apps are closed, and unsaved work in them is lost.</p>
      <form onSubmit={submit}>
        <label>
          Server address
          <input name="server" defaultValue={DEFAULT_SERVER} required />
        </label>
        <label>
          One-time code
          <input name="code" placeholder="K7F2-9QXM" required autoComplete="off" />
        </label>
        <label className="check">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          I have read this and agree to be monitored on this computer.
        </label>
        {error && <p className="error">{error}</p>}
        <button disabled={!accepted || busy}>{busy ? "Connecting…" : "Start"}</button>
      </form>
    </>
  );
}

function UpdatePrompt({ version }: { version: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function install() {
    setBusy(true);
    setError("");
    try {
      await invoke("install_update");
    } catch (message) {
      setError(String(message));
      setBusy(false);
    }
  }

  return (
    <section className="update" role="alert">
      <h2>Update available</h2>
      <p>Hujii {version} is ready. Please update now. Hujii restarts by itself and stays set up.</p>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button onClick={install} disabled={busy}>
          {busy ? "Updating…" : "Update now"}
        </button>
        <button className="secondary" onClick={() => invoke("hide_window")} disabled={busy}>
          Later
        </button>
      </div>
    </section>
  );
}

function Running({ status }: { status: Status }) {
  const state = STATES[status.state] ?? { label: "Connecting…", tone: "warn" };
  return (
    <>
      <img className="logo" src={logo} alt="" />
      <h1>Hujii</h1>
      <p className={`state ${state.tone}`}>{state.label}</p>
      <dl>
        <dt>Server</dt>
        <dd>{status.server}</dd>
        <dt>Last contact</dt>
        <dd>{status.last_sync ? new Date(status.last_sync).toLocaleTimeString() : "Not yet"}</dd>
        <dt>Waiting to send</dt>
        <dd>{status.queued}</dd>
      </dl>
      <p>Your employer can see:</p>
      <ul>
        {COLLECTED.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p>Closing this window keeps Hujii running in the system tray.</p>
    </>
  );
}

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    const read = () => invoke<Status>("status").then(setStatus);
    read();
    const timer = setInterval(read, 1500);
    return () => clearInterval(timer);
  }, []);

  if (!status) return null;
  return (
    <main>
      {status.update && <UpdatePrompt version={status.update} />}
      {status.enrolled ? <Running status={status} /> : <Setup removed={status.state === "removed"} />}
    </main>
  );
}
