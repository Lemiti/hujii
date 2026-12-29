import { Monitor, Moon, Palette, Sun } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ACCENTS, MODES, setAccent, setMode, useTheme, type Accent, type Mode } from "@/lib/theme-store"

const MODE_LABELS = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  system: { label: "System", icon: Monitor },
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ backgroundColor: color }} />
}

/** Compact menu for headers. */
export function ThemeMenu() {
  const { mode, accent } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change theme">
          <Palette />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode} onValueChange={(value) => setMode(value as Mode)}>
          {MODES.map((id) => {
            const { label, icon: Icon } = MODE_LABELS[id]
            return (
              <DropdownMenuRadioItem key={id} value={id}>
                <Icon /> {label}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Colour</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={accent} onValueChange={(value) => setAccent(value as Accent)}>
          {ACCENTS.map((item) => (
            <DropdownMenuRadioItem key={item.id} value={item.id}>
              <Swatch color={item.swatch} /> {item.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Full picker for the settings page. */
export function ThemeSettings() {
  const { mode, accent } = useTheme()
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Appearance" className="flex flex-wrap gap-2">
        {MODES.map((id) => {
          const { label, icon: Icon } = MODE_LABELS[id]
          return (
            <Button key={id} variant={mode === id ? "default" : "outline"} aria-pressed={mode === id} onClick={() => setMode(id)}>
              <Icon /> {label}
            </Button>
          )
        })}
      </div>
      <div role="group" aria-label="Colour" className="flex flex-wrap gap-2">
        {ACCENTS.map((item) => (
          <Button
            key={item.id}
            variant="outline"
            aria-pressed={accent === item.id}
            className={accent === item.id ? "ring-2 ring-primary" : undefined}
            onClick={() => setAccent(item.id)}
          >
            <Swatch color={item.swatch} /> {item.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
