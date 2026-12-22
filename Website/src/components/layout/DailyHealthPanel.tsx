import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate } from "react-router-dom"
import {
  Activity,
  Bike,
  Droplets,
  Flame,
  Footprints,
  Heart,
  Link2,
  Moon,
  Plus,
  Smile,
  Unlink,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { RootState } from "@/Redex/store/store"
import {
  DailyHealthLog,
  DailyHealthLogInput,
  EnergyLevel,
  EnergyLevelEnum,
  MoodLevel,
  MoodLevelEnum,
  SleepQuality,
  SleepQualityEnum,
  StressLevel,
  StressLevelEnum,
} from "@/Redex/types/Types"
import {
  useCreateDailyHealthLogMutation,
  useGetDailyHealthHistoryQuery,
  useGetTodayDailyHealthLogQuery,
} from "@/Redex/service/DailyHealthLog/DailyHealthLog"
import { useWebHealthSync } from "@/hooks/useWebHealthSync"

function todayKey() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

function pretty(value?: string | null) {
  if (!value) return "—"
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function numberOrUndefined(value: string) {
  if (value.trim() === "") return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function percent(current?: number | null, goal?: number | null) {
  if (!goal || goal <= 0) return 0
  return Math.min(100, Math.round(((current ?? 0) / goal) * 100))
}

function dateLabel(value?: string | Date | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
}

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { message?: string } }).data
    if (data?.message) return data.message
  }
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status?: string | number }).status
    if (status === "FETCH_ERROR") return "The health server is not responding."
  }
  return "Could not save today's log."
}

const MOODS = Object.values(MoodLevelEnum)
const SLEEP = Object.values(SleepQualityEnum)
const STRESS = Object.values(StressLevelEnum)
const ENERGY = Object.values(EnergyLevelEnum)

function AutoStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-emerald-100 bg-white px-3 py-2.5 text-center">
      <p className="font-heading text-base font-bold text-brand-dark">{value}</p>
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
    </div>
  )
}

export function DailyHealthPanel({
  soft = false,
  compact = false,
  checkInOnly = false,
}: {
  soft?: boolean
  compact?: boolean
  checkInOnly?: boolean
}) {
  const userId = useSelector((state: RootState) => state.userInfo.userId)
  const { data: today, isLoading, isError, refetch } = useGetTodayDailyHealthLogQuery()
  const { data: history } = useGetDailyHealthHistoryQuery({ limit: 7 })
  const [createLog, { isLoading: creating }] = useCreateDailyHealthLogMutation()
  const updating = creating

  const seedSteps = today?.steps ?? 0
  const webHealth = useWebHealthSync(seedSteps)

  const [mood, setMood] = useState("")
  const [sleepQuality, setSleepQuality] = useState("")
  const [stressLevel, setStressLevel] = useState("")
  const [energyLevel, setEnergyLevel] = useState("")
  const [water, setWater] = useState("")
  const [sleepHours, setSleepHours] = useState("")
  const [weightKg, setWeightKg] = useState("")
  const [notes, setNotes] = useState("")

  useEffect(() => {
    if (!today) return
    setMood(today.mood ?? "")
    setSleepQuality(today.sleepQuality ?? "")
    setStressLevel(today.stressLevel ?? "")
    setEnergyLevel(today.energyLevel ?? "")
    setWater(today.waterIntakeMl ? String(today.waterIntakeMl) : "")
    setSleepHours(today.sleepHours ? String(today.sleepHours) : "")
    setWeightKg(today.weightKg ? String(today.weightKg) : "")
    setNotes(today.notes ?? "")
  }, [today])

  // Auto-save steps / calories / active minutes — no manual form needed
  useEffect(() => {
    if (!webHealth.linked || webHealth.steps <= 0 || !userId) return

    const date = todayKey()
    const payload = {
      steps: webHealth.steps,
      caloriesBurned: webHealth.caloriesFromSteps,
      activeMinutes: webHealth.activeMinutesFromSteps,
      distanceKm: Math.round(webHealth.steps * 0.75) / 1000,
      source: "DEVICE" as const,
    }

    const t = window.setTimeout(async () => {
      try {
        await createLog({ date, ...payload } as DailyHealthLogInput).unwrap()
        refetch()
      } catch {
        /* silent auto-sync */
      }
    }, 2500)
    return () => window.clearTimeout(t)
  }, [
    webHealth.linked,
    webHealth.steps,
    webHealth.caloriesFromSteps,
    webHealth.activeMinutesFromSteps,
    today,
    userId,
    createLog,
    refetch,
  ])

  const liveSteps = Math.max(webHealth.steps, today?.steps ?? 0)
  const liveCalories = Math.max(
    webHealth.caloriesFromSteps,
    today?.caloriesBurned ?? 0,
  )
  const liveActive = Math.max(
    webHealth.activeMinutesFromSteps,
    today?.activeMinutes ?? 0,
  )
  const autoOn = webHealth.linked && webHealth.tracking

  // Turn on automatic tracking as soon as Health Daily opens
  useEffect(() => {
    if (!webHealth.linked) {
      void webHealth.connect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- connect once on mount
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const date = todayKey()
    const fields = {
      // Manual check-in only
      mood: (mood || undefined) as MoodLevel | undefined,
      sleepQuality: (sleepQuality || undefined) as SleepQuality | undefined,
      stressLevel: (stressLevel || undefined) as StressLevel | undefined,
      energyLevel: (energyLevel || undefined) as EnergyLevel | undefined,
      waterIntakeMl: numberOrUndefined(water),
      sleepHours: numberOrUndefined(sleepHours),
      weightKg: numberOrUndefined(weightKg),
      notes: notes.trim() || undefined,
      // Automatic activity — always taken from sensors / live sync
      steps: liveSteps || undefined,
      activeMinutes: liveActive || undefined,
      caloriesBurned: liveCalories || undefined,
      distanceKm: liveSteps ? Math.round(liveSteps * 0.75) / 1000 : undefined,
      source: (autoOn || liveSteps > 0 ? "DEVICE" : "MANUAL") as
        | "DEVICE"
        | "MANUAL",
    }

    const payload = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined)
    ) as Partial<Omit<DailyHealthLogInput, "userId" | "date">>

    try {
      await createLog({ date, ...payload } as DailyHealthLogInput).unwrap()
      toast.success("Saved — automatic activity kept in sync")
      refetch()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const activity = useMemo(() => {
    return {
      sample: false,
      steps: liveSteps,
      stepsGoal: today?.stepsGoal ?? 10000,
      water: today?.waterIntakeMl ?? (Number(water) || 0),
      waterGoal: today?.waterGoalMl ?? 2000,
      sleep: today?.sleepHours ?? (Number(sleepHours) || 0),
      sleepGoal: today?.sleepGoalHours ?? 8,
      activeMinutes: liveActive,
      calories: liveCalories,
      mood: today?.mood ? pretty(today.mood) : "—",
      heart: 0,
      auto: autoOn,
    }
  }, [today, liveSteps, liveActive, liveCalories, water, sleepHours, autoOn])

  if (soft) {
    return <SoftToday {...activity} />
  }

  if (checkInOnly || compact) {
    return (
      <section className="space-y-4 pt-3">
        {!checkInOnly ? (
          <>
            <ActivityRings
              steps={liveSteps}
              stepsGoal={today?.stepsGoal ?? 10000}
              activeMinutes={liveActive}
              water={today?.waterIntakeMl ?? (Number(water) || 0)}
              waterGoal={today?.waterGoalMl ?? 2000}
            />
            <p className="text-xs text-muted-foreground">
              Automatic activity sync is available through the Daryeel mobile
              app.
            </p>
          </>
        ) : null}

        <div className="rounded-xl border border-blue-100 bg-slate-50/50 p-3 sm:p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Manual
          </p>
          <p className="mt-1 text-sm font-semibold text-brand-dark">
            How are you feeling today?
          </p>
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mood">
                <Select value={mood} onChange={setMood} options={MOODS} />
              </Field>
              <Field label="Sleep">
                <Select
                  value={sleepQuality}
                  onChange={setSleepQuality}
                  options={SLEEP}
                />
              </Field>
              <Field label="Energy">
                <Select
                  value={energyLevel}
                  onChange={setEnergyLevel}
                  options={ENERGY}
                />
              </Field>
              <Field label="Stress">
                <Select
                  value={stressLevel}
                  onChange={setStressLevel}
                  options={STRESS}
                />
              </Field>
            </div>

            <details className="rounded-xl border border-blue-100 bg-white p-3">
              <summary className="cursor-pointer text-sm font-semibold text-brand-dark">
                Optional measurements
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Water (ml)">
                  <Input
                    inputMode="numeric"
                    value={water}
                    onChange={(e) => setWater(e.target.value)}
                    placeholder="2000"
                  />
                </Field>
                <Field label="Sleep (hours)">
                  <Input
                    inputMode="decimal"
                    value={sleepHours}
                    onChange={(e) => setSleepHours(e.target.value)}
                    placeholder="7.5"
                  />
                </Field>
                <Field label="Weight (kg)">
                  <Input
                    inputMode="decimal"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="70"
                  />
                </Field>
                <Field label="Notes">
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="How the day felt"
                  />
                </Field>
              </div>
            </details>

            <Button
              type="submit"
              disabled={creating || updating || isLoading}
              className="h-10 rounded-xl"
            >
              {creating || updating ? "Saving…" : "Save Check-in"}
            </Button>
          </form>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-heading text-xl font-bold text-brand-dark">
          Health Daily
        </h2>
        <p className="text-sm text-muted-foreground">
          {dateLabel(todayKey())} · Automatic activity + manual check-in
        </p>
      </div>

      <GoogleHealthConnectCard
        linked={webHealth.linked}
        tracking={webHealth.tracking}
        available={webHealth.available}
        error={webHealth.error}
        onConnect={() => void webHealth.connect()}
        onDisconnect={() => webHealth.disconnect()}
      />

      {isError && (
        <p className="text-sm text-muted-foreground">
          Today's log could not be loaded. You can still save a new one.
        </p>
      )}

      <ActivityRings
        steps={liveSteps}
        stepsGoal={today?.stepsGoal ?? 10000}
        activeMinutes={liveActive}
        water={today?.waterIntakeMl ?? (Number(water) || 0)}
        waterGoal={today?.waterGoalMl ?? 2000}
      />

      <ActivityBoard {...activity} />

      {/* Automatic metrics — not in the form */}
      <Card className="border-emerald-100 bg-emerald-50/30 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-brand-dark">
                Automatic (Google Health)
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Steps, active minutes & calories sync by themselves — no typing.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${
                autoOn
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {autoOn ? "LIVE" : "STANDBY"}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <AutoStat label="Steps" value={liveSteps.toLocaleString()} />
            <AutoStat label="Active min" value={String(liveActive)} />
            <AutoStat label="Calories" value={String(liveCalories)} />
            <AutoStat
              label="Distance"
              value={`${(liveSteps * 0.00075).toFixed(2)} km`}
            />
          </div>
        </CardContent>
      </Card>

      {today && <LogDetails log={today} />}

      <Card className="border-blue-100 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-brand-dark">
              Daily Check-in
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Manual
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            How are you feeling today? Activity numbers stay automatic.
          </p>
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mood">
                <Select value={mood} onChange={setMood} options={MOODS} />
              </Field>
              <Field label="Sleep">
                <Select
                  value={sleepQuality}
                  onChange={setSleepQuality}
                  options={SLEEP}
                />
              </Field>
              <Field label="Energy">
                <Select
                  value={energyLevel}
                  onChange={setEnergyLevel}
                  options={ENERGY}
                />
              </Field>
              <Field label="Stress">
                <Select
                  value={stressLevel}
                  onChange={setStressLevel}
                  options={STRESS}
                />
              </Field>
            </div>

            <details className="rounded-xl border border-blue-100 bg-blue-50/30 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-brand-dark">
                Optional measurements
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Water (ml)">
                  <Input
                    inputMode="numeric"
                    value={water}
                    onChange={(e) => setWater(e.target.value)}
                    placeholder="2000"
                  />
                </Field>
                <Field label="Sleep (hours)">
                  <Input
                    inputMode="decimal"
                    value={sleepHours}
                    onChange={(e) => setSleepHours(e.target.value)}
                    placeholder="7.5"
                  />
                </Field>
                <Field label="Weight (kg)">
                  <Input
                    inputMode="decimal"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="70"
                  />
                </Field>
                <Field label="Notes">
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="How the day felt"
                  />
                </Field>
              </div>
            </details>

            <Button
              type="submit"
              disabled={creating || updating || isLoading}
              className="h-11 rounded-xl sm:w-auto"
            >
              {creating || updating ? "Saving…" : "Save Check-in"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {(history ?? []).length > 0 && (
        <Card className="border-blue-100 shadow-sm">
          <CardContent className="p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-brand-dark">Recent days</h3>
            <ul className="mt-3 divide-y divide-blue-50">
              {(history ?? []).map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-medium text-brand-dark">{dateLabel(log.date)}</span>
                  <span className="text-muted-foreground">
                    {pretty(log.mood)} · {log.steps ?? 0} steps · {log.waterIntakeMl ?? 0} ml
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </section>
  )
}

type ActivityProps = {
  sample: boolean
  steps: number
  stepsGoal: number
  water: number
  waterGoal: number
  sleep: number
  sleepGoal: number
  activeMinutes: number
  calories: number
  mood: string
  heart: number
  auto?: boolean
}

function GoogleHealthConnectCard({
  linked,
  tracking,
  available,
  error,
  onConnect,
  onDisconnect,
}: {
  linked: boolean
  tracking: boolean
  available: boolean | null
  error: string | null
  onConnect: () => void
  onDisconnect: () => void
}) {
  return (
    <Card
      className={`border shadow-sm ${
        linked ? "border-emerald-200 bg-emerald-50/40" : "border-blue-100"
      }`}
    >
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
            {linked ? (
              <Link2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <Activity className="h-5 w-5 text-primary" />
            )}
          </div>
          <div>
            <p className="font-heading text-sm font-semibold text-brand-dark">
              {linked ? "Google Health linked" : "Connect Google Health"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {linked
                ? tracking
                  ? "Automatic sync is active on this device."
                  : "Automatic activity sync is available through the Daryeel mobile app."
                : "Connect Google Health to automatically sync your activity."}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-primary">
                Learn more
              </summary>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {available === false
                  ? "This browser may not expose continuous step sensors. Use the Daryeel mobile app for full automatic sync."
                  : "Steps, active minutes, calories, and distance sync automatically when sensors are available."}
                {error ? ` ${error}` : ""}
              </p>
            </details>
          </div>
        </div>
        {linked ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={onDisconnect}
          >
            <Unlink className="mr-1.5 h-3.5 w-3.5" />
            Unlink
          </Button>
        ) : (
          <Button type="button" size="sm" className="shrink-0" onClick={onConnect}>
            <Link2 className="mr-1.5 h-3.5 w-3.5" />
            Connect Google Health
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function ActivityRings({
  steps,
  stepsGoal,
  activeMinutes,
  water,
  waterGoal,
}: {
  steps: number
  stepsGoal: number
  activeMinutes: number
  water: number
  waterGoal: number
}) {
  const move = percent(steps, stepsGoal)
  const exercise = percent(activeMinutes, 30)
  const hydrate = percent(water, waterGoal)
  return (
    <Card className="border-blue-100 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <p className="font-heading text-sm font-semibold text-brand-dark">
          Today&apos;s Activity
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Ring
            label="Move"
            value={steps.toLocaleString()}
            unit="steps"
            pct={move}
            color="#EA4335"
          />
          <Ring
            label="Exercise"
            value={String(activeMinutes)}
            unit="min"
            pct={exercise}
            color="#34A853"
          />
          <Ring
            label="Hydration"
            value={String(water)}
            unit="ml"
            pct={hydrate}
            color="#4285F4"
          />
        </div>
      </CardContent>
    </Card>
  )
}

function Ring({
  label,
  value,
  unit,
  pct,
  color,
}: {
  label: string
  value: string
  unit: string
  pct: number
  color: string
}) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="relative h-20 w-20 sm:h-24 sm:w-24">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(${color} ${pct}%, #E8EEF7 0)`,
            mask: "radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))",
            WebkitMask:
              "radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))",
          }}
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <p className="font-heading text-sm font-bold text-brand-dark sm:text-base">
            {value}
          </p>
          <p className="text-[10px] text-muted-foreground">{unit}</p>
        </div>
      </div>
      <p className="text-xs font-semibold" style={{ color }}>
        {label}
      </p>
    </div>
  )
}

function SoftToday(props: ActivityProps) {
  const navigate = useNavigate()
  return (
    <Card className="overflow-hidden border-blue-100 bg-white shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="font-heading text-base font-bold text-brand-dark">
              Activity
            </p>
            <p className="text-xs text-muted-foreground">
              {dateLabel(todayKey())}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="h-8 rounded-full"
            onClick={() => navigate("/dashboard?section=health")}
          >
            <Plus className="h-3.5 w-3.5" />
            Open
          </Button>
        </div>
        <ActivityBoard {...props} compact />
      </CardContent>
    </Card>
  )
}

function ActivityBoard({
  steps,
  stepsGoal,
  water,
  waterGoal,
  sleep,
  activeMinutes,
  calories,
  heart,
  mood,
  auto,
  compact = false,
}: ActivityProps & { compact?: boolean }) {
  const stepPct = percent(steps, stepsGoal)
  const calPct = percent(calories, 500)
  const waterPct = percent(water, waterGoal)

  return (
    <div
      className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}
    >
      <div
        className={`relative overflow-hidden rounded-3xl bg-primary p-5 text-white shadow-sm ${compact ? "" : "sm:row-span-2"}`}
      >
        <div className="mb-4 flex items-center gap-2">
          <Footprints className="h-5 w-5" />
          <span className="font-heading font-semibold">Walk</span>
          {auto ? (
            <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold tracking-wide">
              LIVE
            </span>
          ) : null}
        </div>
        <div className="relative mx-auto h-36 w-36">
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(#ffffff ${stepPct}%, rgba(255,255,255,0.25) 0)`,
              mask: "radial-gradient(farthest-side, transparent calc(100% - 12px), #000 calc(100% - 11px))",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 12px), #000 calc(100% - 11px))",
            }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Footprints className="mb-1 h-5 w-5" />
            <p className="font-heading text-2xl font-bold">
              {steps.toLocaleString()}
            </p>
            <p className="text-xs text-white/80">Steps</p>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-white/85">
          Goal {stepsGoal.toLocaleString()} · {stepPct}%
        </p>
        <p className="mt-1 text-center text-[11px] text-white/70">
          {auto ? "Automatic" : "Manual / standby"}
        </p>
      </div>

      <ActivityTile
        icon={Moon}
        title="Sleep"
        value={sleep.toFixed(1)}
        unit="Hours"
        accent="text-orange-500"
        bubble="bg-orange-50 text-orange-500"
      />
      <ActivityTile
        icon={Heart}
        title="Heart"
        value={String(heart)}
        unit="bpm"
        accent="text-red-500"
        bubble="bg-red-50 text-red-500"
        spark
      />
      <ActivityTile
        icon={Activity}
        title="Exercise"
        value={String(Math.max(1, Math.round(activeMinutes / 60) || activeMinutes))}
        unit={activeMinutes >= 60 ? "Hours" : "Min"}
        accent="text-sky-600"
        bubble="bg-sky-50 text-sky-600"
        bars
      />
      <ActivityTile
        icon={Flame}
        title="Calories"
        value={String(Math.round(calories))}
        unit="Kcal"
        accent="text-emerald-600"
        bubble="bg-emerald-50 text-emerald-600"
        ring={calPct}
      />
      <ActivityTile
        icon={Droplets}
        title="Water"
        value={String(water)}
        unit="ml"
        accent="text-cyan-600"
        bubble="bg-cyan-50 text-cyan-600"
        ring={waterPct}
      />
      {!compact ? (
        <>
          <ActivityTile
            icon={Bike}
            title="Active"
            value={String(activeMinutes)}
            unit="Minutes"
            accent="text-sky-700"
            bubble="bg-sky-50 text-sky-700"
          />
          <ActivityTile
            icon={Smile}
            title="Mood"
            value={mood}
            unit="Today"
            accent="text-primary"
            bubble="bg-blue-50 text-primary"
          />
        </>
      ) : null}
    </div>
  )
}

function ActivityTile({
  icon: Icon,
  title,
  value,
  unit,
  accent,
  bubble,
  spark,
  bars,
  ring,
}: {
  icon: typeof Footprints
  title: string
  value: string
  unit: string
  accent: string
  bubble: string
  spark?: boolean
  bars?: boolean
  ring?: number
}) {
  return (
    <div className="rounded-3xl border border-blue-100 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <span
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${bubble}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-sm font-semibold text-brand-dark">{title}</p>
      </div>
      {spark ? (
        <div className="mb-2 flex h-5 items-end gap-1">
          {[8, 14, 10, 16, 12, 18, 11].map((h, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-red-400/70"
              style={{ height: h }}
            />
          ))}
        </div>
      ) : null}
      {bars ? (
        <div className="mb-2 flex h-5 items-end gap-1">
          {[10, 16, 12, 20, 14, 18].map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-sky-400/70"
              style={{ height: h }}
            />
          ))}
        </div>
      ) : null}
      {typeof ring === "number" ? (
        <div className="relative mx-auto mb-1 flex h-16 w-16 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(var(--color-primary, #146AFB) ${ring}%, #E2E8F0 0)`,
              mask: "radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px))",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px))",
            }}
          />
          <div className="text-center">
            <p className={`font-heading text-sm font-bold ${accent}`}>{value}</p>
          </div>
        </div>
      ) : (
        <p className={`font-heading text-2xl font-bold ${accent}`}>{value}</p>
      )}
      <p className="text-xs text-muted-foreground">{unit}</p>
    </div>
  )
}

function LogDetails({ log }: { log: DailyHealthLog }) {
  const rows = [
    ["Mood", pretty(log.mood)],
    ["Sleep quality", pretty(log.sleepQuality)],
    ["Stress", pretty(log.stressLevel)],
    ["Energy", pretty(log.energyLevel)],
    ["Activity", pretty(log.activityLevel)],
    ["Pain", pretty(log.painLevel)],
    ["Distance", log.distanceKm ? `${log.distanceKm} km` : "—"],
    ["Active minutes", String(log.activeMinutes ?? 0)],
    ["Calories burned", String(log.caloriesBurned ?? 0)],
    ["Weight", log.weightKg ? `${log.weightKg} kg` : "—"],
    ["Hydration", pretty(log.hydrationStatus)],
    ["Steps goal", pretty(log.stepsGoalStatus)],
    ["Water goal", pretty(log.waterGoalStatus)],
    ["Sleep goal", pretty(log.sleepGoalStatus)],
    ["Source", pretty(log.source)],
  ]

  return (
    <Card className="border-blue-100 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-brand-dark">Today's record</h3>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium text-brand-dark">{value}</dd>
            </div>
          ))}
        </dl>
        {log.notes && (
          <p className="mt-3 text-sm text-muted-foreground">{log.notes}</p>
        )}
      </CardContent>
    </Card>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-blue-50 bg-blue-50/40 p-3">
      <p className="text-sm font-medium text-brand-dark">{label}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
      <div className="mt-2">{children}</div>
    </div>
  )
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string
  onChange: (value: string) => void
  options: string[]
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="flex h-10 w-full rounded-xl border border-blue-100 bg-white px-3 text-sm text-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <option value="">Select</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {pretty(option)}
        </option>
      ))}
    </select>
  )
}
