import { useState } from "react";
import { AlarmClock, BellRing, Coffee, Repeat, Sofa, Timer, Volume2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsSection";
import { setPomodoroSettings, usePomodoro } from "@/hooks/usePomodoro";
import { playAlarm, primeAudio } from "@/lib/alarmSound";
import type { AlarmStyle, PomodoroSettings as Settings } from "@/lib/pomodoro";

type MinuteKey = "focus" | "short" | "long" | "rounds";

const ROWS: { key: MinuteKey; title: string; description: string; icon: JSX.Element; options: number[]; unit: string }[] = [
  { key: "focus", title: "Focus length", description: "How long each Pomodoro lasts.", icon: <Timer className="h-4 w-4" />,
    options: [10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90], unit: "min" },
  { key: "short", title: "Short break", description: "The break after each focus session.", icon: <Coffee className="h-4 w-4" />,
    options: [2, 3, 5, 10, 15], unit: "min" },
  { key: "long", title: "Long break", description: "The longer break after a full set.", icon: <Sofa className="h-4 w-4" />,
    options: [10, 15, 20, 25, 30, 45], unit: "min" },
  { key: "rounds", title: "Sessions per set", description: "Focus sessions before the long break.", icon: <Repeat className="h-4 w-4" />,
    options: [2, 3, 4, 5, 6, 8], unit: "" },
];

/** Pomodoro lengths, saved on this device. Changes apply from the next session. */
export function PomodoroSettings() {
  const { settings } = usePomodoro();
  return (
    <SettingsGroup>
      {ROWS.map((row) => {
        const value = settings[row.key];
        // Keep a value saved outside the list (e.g. from storage) selectable.
        const options = row.options.includes(value) ? row.options : [...row.options, value].sort((a, b) => a - b);
        return (
          <SettingsRow key={row.key} icon={row.icon} title={row.title} description={row.description}>
            <Select value={String(value)} onValueChange={(v) => setPomodoroSettings({ [row.key]: Number(v) } as Partial<Settings>)}>
              <SelectTrigger className="w-full rounded-xl sm:w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((n) => (
                  <SelectItem key={n} value={String(n)}>{row.unit ? `${n} ${row.unit}` : n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
        );
      })}
      <SettingsRow
        icon={<AlarmClock className="h-4 w-4" />}
        title="Alarm"
        description="What happens when a session ends."
      >
        <div className="flex items-center gap-2">
          <Select value={settings.alarm} onValueChange={(v) => setPomodoroSettings({ alarm: v as AlarmStyle })}>
            <SelectTrigger className="w-full rounded-xl sm:w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="strong">Alarm — rings until stopped</SelectItem>
              <SelectItem value="gentle">Chime — one soft sound</SelectItem>
              <SelectItem value="off">Silent</SelectItem>
            </SelectContent>
          </Select>
          {settings.alarm !== "off" && (
            <Button
              variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-xl"
              aria-label="Test the alarm" title="Test the alarm (3 s)"
              onClick={() => { primeAudio(); playAlarm(settings.alarm as "strong" | "gentle", 3); }}
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </SettingsRow>
      <NotificationRow />
    </SettingsGroup>
  );
}

/** System notifications reach you when NoSkip is in a background tab or another app is in front. */
function NotificationRow() {
  const supported = typeof window !== "undefined" && "Notification" in window;
  const [permission, setPermission] = useState(supported ? Notification.permission : "denied");

  return (
    <SettingsRow
      className="flex-row items-center"
      icon={<BellRing className="h-4 w-4" />}
      title="Desktop notifications"
      description={
        !supported ? "This browser can't show notifications."
          : permission === "denied" ? "Blocked — allow notifications for this site in your browser settings."
          : "Pops up outside the browser when a session ends, so you notice even in another app."
      }
    >
      {supported && permission === "default" && (
        <Button
          variant="outline" size="sm" className="rounded-xl"
          onClick={async () => setPermission(await Notification.requestPermission())}
        >
          Turn on
        </Button>
      )}
      {permission === "granted" && <span className="text-xs font-medium text-muted-foreground">On</span>}
    </SettingsRow>
  );
}
