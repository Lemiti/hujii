// Holds the light/dark mode and the colour theme. Saved in this browser and
// kept in step across tabs. The colours themselves are in index.css.
import { useSyncExternalStore } from "react"

export const MODES = ["light", "dark", "system"] as const
export type Mode = (typeof MODES)[number]

export const ACCENTS = [
  { id: "petrol", label: "Petrol", swatch: "#0e6070" },
  { id: "ocean", label: "Ocean", swatch: "#1d5fd1" },
  { id: "violet", label: "Violet", swatch: "#6d3fc4" },
  { id: "forest", label: "Forest", swatch: "#27703a" },
  { id: "rose", label: "Rose", swatch: "#b3265e" },
] as const
export type Accent = (typeof ACCENTS)[number]["id"]

type Theme = { mode: Mode; accent: Accent }

const MODE_KEY = "theme"
const ACCENT_KEY = "accent"
const systemDark = window.matchMedia("(prefers-color-scheme: dark)")
const listeners = new Set<() => void>()

function load(): Theme {
  const mode = localStorage.getItem(MODE_KEY)
  const accent = localStorage.getItem(ACCENT_KEY)
  return {
    mode: MODES.find((item) => item === mode) ?? "system",
    accent: ACCENTS.find((item) => item.id === accent)?.id ?? "petrol",
  }
}

let theme = load()

const isDark = () => theme.mode === "dark" || (theme.mode === "system" && systemDark.matches)

function apply() {
  const root = document.documentElement
  root.classList.toggle("dark", isDark())
  root.dataset.accent = theme.accent
}

function update(next: Theme) {
  theme = next
  apply()
  listeners.forEach((listener) => listener())
}

export function setMode(mode: Mode) {
  localStorage.setItem(MODE_KEY, mode)
  update({ ...theme, mode })
}

export function setAccent(accent: Accent) {
  localStorage.setItem(ACCENT_KEY, accent)
  update({ ...theme, accent })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => theme)
}

apply()
systemDark.addEventListener("change", apply)
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key === MODE_KEY || event.key === ACCENT_KEY) update(load())
})
// Pressing "d" outside a text field switches between light and dark.
window.addEventListener("keydown", (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key.toLowerCase() !== "d") return
  if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable='true']")) return
  setMode(isDark() ? "light" : "dark")
})
