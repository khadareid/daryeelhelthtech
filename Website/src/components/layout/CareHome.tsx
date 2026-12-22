import { FormEvent, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  Activity,
  ArrowRight,
  Calendar,
  CreditCard,
  FileText,
  Filter,
  HeartPulse,
  Hospital,
  IdCard,
  Search,
  ShieldAlert,
  Stethoscope,
  UserRound,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { DashboardData } from "@/Redex/service/Dashboard/Dashboard"
import {
  doctorDisplayName,
  doctorPhoto,
  useListDoctorsQuery,
} from "@/Redex/service/doctors/DoctorsApi"
import {
  useListChronicConditionsQuery,
  useListDiagnosesQuery,
} from "@/Redex/service/health/HealthApi"
import { useListPaymentsQuery } from "@/Redex/service/care/CareApi"
import { useGetTodayDailyHealthLogQuery } from "@/Redex/service/DailyHealthLog/DailyHealthLog"
import { PatientIdCard } from "@/components/common/PatientIdCard"
import { HospitalRequestsQuickActions } from "@/components/healthcare/HospitalRequestsQuickActions"
import { IdentityCodeBanner } from "@/components/healthcare/IdentityCodeBanner"
import { DailyHealthPanel } from "./DailyHealthPanel"
import { siteConfig } from "@/config/site"
function greetingForNow() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

function initials(name?: string) {
  const first = String(name || "")
    .trim()
    .charAt(0)
  return first ? first.toUpperCase() : "U"
}

function percent(current?: number | null, goal?: number | null) {
  if (!goal || goal <= 0) return 0
  return Math.min(100, Math.round(((current ?? 0) / goal) * 100))
}

function formatWhen(iso?: string | null) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return {
    date: d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
    time: d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }
}

const QUICK_ACTIONS = [
  {
    title: "Book Hospital",
    icon: Hospital,
    to: "/dashboard?section=book",
  },
  {
    title: "Doctors",
    icon: Stethoscope,
    to: "/dashboard?section=doctors",
  },
  {
    title: "My Bookings",
    icon: Calendar,
    to: "/dashboard?section=healthcare",
  },
  {
    title: "Payments",
    icon: CreditCard,
    to: "/dashboard?section=payments",
  },
  {
    title: "Daily Health",
    icon: HeartPulse,
    to: "/dashboard?section=health",
  },
  {
    title: "Vitals",
    icon: Activity,
    to: "/dashboard?section=vitals",
  },
  {
    title: "Conditions",
    icon: HeartPulse,
    to: "/dashboard?section=conditions",
  },
  {
    title: "Records",
    icon: FileText,
    to: "/dashboard?section=records",
  },
  {
    title: "Health ID",
    icon: IdCard,
    to: "/dashboard?section=health-id",
  },
]

type SearchScope = "all" | "hospitals" | "doctors"

export function CareHome({
  name,
  image,
  data,
  healthId,
  dateOfBirth,
  bloodGroup,
  emergencyContact,
  allergies,
}: {
  name: string
  image?: string
  data?: DashboardData
  healthId?: string | null
  dateOfBirth?: string | Date | null
  bloodGroup?: string | null
  emergencyContact?: string | null
  allergies?: string | null
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<SearchScope>("all")
  const [checkInOpen, setCheckInOpen] = useState(false)

  const { data: doctors = [], isLoading: doctorsLoading } = useListDoctorsQuery({
    limit: 8,
  })
  const { data: todayLog } = useGetTodayDailyHealthLogQuery()
  const { data: conditions = [] } = useListChronicConditionsQuery()
  const { data: diagnoses = [] } = useListDiagnosesQuery()
  const { data: payments = [] } = useListPaymentsQuery({ limit: 10 })

  const upcoming = data?.appointmentsOverview?.upcoming?.[0]
  const upcomingWhen = formatWhen(upcoming?.scheduledAt)
  const summary = data?.summary

  const conditionCards = useMemo(() => {
    const fromConditions = conditions.slice(0, 3).map((c) => ({
      id: c.id,
      name: c.condition,
      source: c.icdCode ? ("doctor" as const) : ("patient" as const),
    }))
    const fromDx = diagnoses.slice(0, 3).map((d) => ({
      id: d.id,
      name: d.diagnosis,
      source: "doctor" as const,
    }))
    return [...fromDx, ...fromConditions].slice(0, 3)
  }, [conditions, diagnoses])

  const pendingPayment = useMemo(() => {
    return (
      payments.find((p) =>
        ["PENDING", "UNPAID", "AWAITING_VERIFICATION", "PROCESSING"].includes(
          String(p.status || "").toUpperCase()
        )
      ) ||
      payments.find((p) =>
        ["PAID", "VERIFIED", "SUCCESS", "COMPLETED"].includes(
          String(p.status || "").toUpperCase()
        )
      ) ||
      null
    )
  }, [payments])

  const steps = todayLog?.steps ?? 0
  const stepsGoal = todayLog?.stepsGoal ?? 10000
  const exercise = todayLog?.activeMinutes ?? 0
  const water = todayLog?.waterIntakeMl ?? 0
  const waterGoal = todayLog?.waterGoalMl ?? 2000
  const sleep = todayLog?.sleepHours ?? 0
  const sleepGoal = todayLog?.sleepGoalHours ?? 8

  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (scope === "doctors") {
      navigate(
        q
          ? `/dashboard?section=doctors&q=${encodeURIComponent(q)}`
          : "/dashboard?section=doctors"
      )
      return
    }
    if (scope === "hospitals") {
      navigate(
        q
          ? `/dashboard?section=hospitals&q=${encodeURIComponent(q)}`
          : "/dashboard?section=hospitals"
      )
      return
    }
    navigate(
      q
        ? `/dashboard?section=hospitals&q=${encodeURIComponent(q)}`
        : "/dashboard?section=hospitals"
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 1. Header — Daryeel Health info */}
      <section className="overflow-hidden rounded-2xl border border-blue-100/80 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#0B3D91] to-[#146AFB] px-4 py-3 text-white sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-100">
            {siteConfig.appName}
          </p>
          <p className="mt-0.5 text-sm text-blue-50/95">
            Your personal health space — hospitals, doctors, records, and
            emergency info in one place.
          </p>
          {/* Compact SaaS identity code — inside header, not above it */}
          <IdentityCodeBanner embedded />
        </div>
        <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5 sm:py-5">
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold tracking-tight text-brand-dark sm:text-2xl">
              {greetingForNow()}, {name}
            </h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Book hospitals, Daryeel doctors, and manage your health records —
              all in one place.
            </p>
            {healthId ? (
              <p className="mt-2 font-mono text-xs font-semibold text-primary">
                Health ID · {healthId}
              </p>
            ) : null}
          </div>
          <Avatar className="hidden h-12 w-12 shrink-0 ring-2 ring-blue-50 sm:flex">
            <AvatarImage src={image || undefined} alt={name} />
            <AvatarFallback className="bg-primary text-sm font-semibold text-white">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
        </div>
      </section>

      {/* 2. Primary booking actions */}
      <section className="grid gap-3 sm:grid-cols-2">
        <article className="group rounded-2xl border border-blue-100 bg-white p-4 shadow-sm transition hover:border-primary/30 hover:shadow-md sm:p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-primary">
            <Hospital className="h-5 w-5" />
          </div>
          <h2 className="mt-3 font-heading text-lg font-bold text-brand-dark">
            Book a Hospital
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Partner hospitals from Daryeel SaaS.
          </p>
          <ul className="mt-3 space-y-1 text-xs text-brand-muted">
            <li>· Hospital</li>
            <li>· Department</li>
            <li>· Doctor</li>
            <li>· Available time</li>
          </ul>
          <Button
            className="mt-4 h-10 rounded-xl"
            onClick={() => navigate("/dashboard?section=book")}
          >
            Book Hospital
          </Button>
        </article>

        <article className="group rounded-2xl border border-blue-100 bg-white p-4 shadow-sm transition hover:border-primary/30 hover:shadow-md sm:p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-primary">
            <Stethoscope className="h-5 w-5" />
          </div>
          <h2 className="mt-3 font-heading text-lg font-bold text-brand-dark">
            Book a Daryeel Doctor
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Independent clinicians from the Daryeel directory.
          </p>
          <ul className="mt-3 space-y-1 text-xs text-brand-muted">
            <li>· Doctor profile</li>
            <li>· Specialty</li>
            <li>· Availability</li>
          </ul>
          <Button
            variant="outline"
            className="mt-4 h-10 rounded-xl border-primary/30 text-primary hover:bg-brand-light"
            onClick={() => navigate("/dashboard?section=doctors")}
          >
            Find a Doctor
          </Button>
        </article>
      </section>

      {/* 3. Global search */}
      <form
        onSubmit={onSearch}
        className="rounded-2xl border border-blue-100 bg-white p-3 shadow-sm sm:p-3.5"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hospitals, doctors, specialties…"
              className="h-11 rounded-xl border-blue-100 bg-white pl-10"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="dash-search-scope">
              Filter
            </label>
            <div className="relative">
              <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <select
                id="dash-search-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as SearchScope)}
                className="h-11 appearance-none rounded-xl border border-blue-100 bg-white pl-8 pr-8 text-sm text-brand-dark outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All</option>
                <option value="hospitals">Hospitals</option>
                <option value="doctors">Doctors</option>
              </select>
            </div>
            <Button type="submit" className="h-11 rounded-xl px-5">
              Search
            </Button>
          </div>
        </div>
      </form>

      {/* Hospital connection requests from Care SaaS */}
      <div id="hospital-requests">
        <HospitalRequestsQuickActions />
      </div>

      {/* Shortcut tiles */}
      <section>
        <h2 className="mb-3 font-heading text-base font-bold text-brand-dark">
          Shortcuts
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK_ACTIONS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => navigate(item.to)}
              className="flex items-center gap-2.5 rounded-xl border border-blue-100 bg-white px-3 py-3 text-left shadow-sm transition hover:border-primary/30 hover:bg-brand-light/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-light text-primary">
                <item.icon className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-brand-dark sm:text-sm">
                {item.title}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Today's Health | Upcoming */}
      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-bold text-brand-dark">
                Today&apos;s Health
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Compact summary of today&apos;s goals
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-lg"
              onClick={() => navigate("/dashboard?section=health")}
            >
              Open Daily Health
            </Button>
          </div>
          <div className="mt-4 space-y-3">
            <HealthBar
              label="Steps"
              value={`${steps.toLocaleString()} / ${stepsGoal.toLocaleString()}`}
              pct={percent(steps, stepsGoal)}
            />
            <HealthBar
              label="Exercise"
              value={`${exercise} min / 30 min`}
              pct={percent(exercise, 30)}
            />
            <HealthBar
              label="Water"
              value={`${water.toLocaleString()} / ${waterGoal.toLocaleString()} ml`}
              pct={percent(water, waterGoal)}
            />
            <HealthBar
              label="Sleep"
              value={`${sleep} h / ${sleepGoal} h`}
              pct={percent(sleep, sleepGoal)}
            />
          </div>
        </article>

        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="font-heading text-base font-bold text-brand-dark">
            Upcoming Appointment
          </h2>
          {upcoming ? (
            <div className="mt-3">
              <p className="text-lg font-semibold text-brand-dark">
                {upcoming.doctorName || "Appointment"}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Daryeel Partner Hospital
              </p>
              <p className="mt-3 text-sm text-brand-dark">
                {typeof upcomingWhen === "object"
                  ? `${upcomingWhen.date}`
                  : "—"}
              </p>
              <p className="text-sm font-medium text-primary">
                {typeof upcomingWhen === "object" ? upcomingWhen.time : ""}
              </p>
              <Badge className="mt-3" variant="secondary">
                {upcoming.status || "Scheduled"}
              </Badge>
              <div className="mt-4">
                <Button
                  className="h-9 rounded-xl"
                  onClick={() =>
                    navigate("/dashboard?section=healthcare&tab=hospitals")
                  }
                >
                  View Booking
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-start">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-primary">
                <Calendar className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-brand-dark">
                No upcoming appointments
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Book a hospital visit or Daryeel doctor when you are ready.
              </p>
              <Button
                className="mt-4 h-9 rounded-xl"
                onClick={() => navigate("/dashboard?section=book")}
              >
                Book an Appointment
              </Button>
            </div>
          )}
        </article>
      </section>

      {/* 6 + 10. Activity | Health ID */}
      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-base font-bold text-brand-dark">
                  Today&apos;s Activity
                </h2>
                <Badge variant="secondary" className="text-[10px]">
                  Automatic
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Synced from Google Health / device when available
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <RingStat
              label="Steps"
              value={String(steps)}
              pct={percent(steps, stepsGoal)}
              color="#146AFB"
            />
            <RingStat
              label="Move"
              value={`${exercise} min`}
              pct={percent(exercise, 30)}
              color="#0B3D91"
            />
            <RingStat
              label="Exercise"
              value={`${exercise} min`}
              pct={percent(exercise, 30)}
              color="#10B981"
            />
            <RingStat
              label="Hydration"
              value={`${water} ml`}
              pct={percent(water, waterGoal)}
              color="#38BDF8"
            />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Automatic activity sync is available through the Daryeel mobile app.
          </p>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-semibold text-primary">
              Learn more
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Some browsers cannot read continuous step sensors. Use the Daryeel
              mobile app or Connect Google Health on the Daily Health page for
              full automatic sync of steps, active minutes, calories, and
              distance.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-3 h-8 rounded-lg"
              onClick={() => navigate("/dashboard?section=health")}
            >
              Connect Google Health
            </Button>
          </details>
        </article>

        <div className="space-y-3">
          {healthId ? (
            <>
              <PatientIdCard
                healthId={healthId}
                fullName={name}
                photoUrl={image}
                dateOfBirth={dateOfBirth}
                bloodGroup={bloodGroup}
                emergencyContact={emergencyContact}
                allergies={allergies}
              />
              <Button
                variant="outline"
                className="h-9 w-full rounded-xl"
                onClick={() => navigate("/dashboard?section=health-id")}
              >
                View Health ID
              </Button>
            </>
          ) : (
            <article className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-blue-200 bg-white p-5 text-center shadow-sm">
              <IdCard className="mx-auto h-8 w-8 text-primary" />
              <p className="mt-3 font-heading text-base font-bold text-brand-dark">
                Daryeel Health ID
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your digital Health ID will appear here once issued.
              </p>
            </article>
          )}
        </div>
      </section>

      {/* 7 + 11. Featured Doctors | Conditions */}
      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-brand-dark">
              Featured Doctors
            </h2>
            <Link
              to="/dashboard?section=doctors"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
            >
              Browse all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {doctorsLoading ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-xl bg-brand-light/60"
                />
              ))}
            </div>
          ) : doctors.length === 0 ? (
            <div className="mt-6 flex flex-col items-center py-6 text-center">
              <UserRound className="h-8 w-8 text-primary/50" />
              <p className="mt-3 text-sm font-medium text-brand-dark">
                No doctors available yet. Check back soon.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {doctors.slice(0, 4).map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-blue-50 bg-slate-50/50 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={doctorPhoto(d)} />
                      <AvatarFallback>
                        {doctorDisplayName(d).slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-brand-dark">
                        {doctorDisplayName(d)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {d.specialty || "General"}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="mt-3 h-8 w-full rounded-lg"
                    onClick={() =>
                      navigate(
                        `/dashboard?section=healthcare&tab=daryeel&doctorId=${encodeURIComponent(d.id)}`
                      )
                    }
                  >
                    Book
                  </Button>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-brand-dark">
              My Conditions
            </h2>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-lg"
              onClick={() => navigate("/dashboard?section=conditions")}
            >
              View Conditions
            </Button>
          </div>
          {conditionCards.length === 0 ? (
            <div className="mt-6 flex flex-col items-center py-6 text-center">
              <ShieldAlert className="h-8 w-8 text-primary/50" />
              <p className="mt-3 text-sm font-medium text-brand-dark">
                No conditions on file
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Patient-reported and doctor-verified conditions appear here.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {conditionCards.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-blue-50 bg-slate-50/60 px-3 py-2.5"
                >
                  <p className="text-sm font-semibold text-brand-dark">
                    {c.name}
                  </p>
                  <Badge
                    variant={c.source === "doctor" ? "success" : "secondary"}
                    className="text-[10px]"
                  >
                    {c.source === "doctor"
                      ? "Doctor Verified"
                      : "Patient Reported"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      {/* 12 + 14. Records | Payment */}
      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-brand-dark">
              Health Records
            </h2>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-lg"
              onClick={() => navigate("/dashboard?section=records")}
            >
              View
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            View-only clinical records created by healthcare staff.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <RecordStat
              label="Visits"
              value={summary?.totalAppointments ?? 0}
            />
            <RecordStat label="Labs" value={summary?.totalLabOrders ?? 0} />
            <RecordStat
              label="Prescriptions"
              value={summary?.totalPrescriptions ?? 0}
            />
            <RecordStat
              label="Documents"
              value={
                (summary?.totalAppointments ?? 0) +
                (summary?.totalLabOrders ?? 0) +
                (summary?.totalPrescriptions ?? 0)
              }
            />
          </div>
        </article>

        {pendingPayment ? (
          <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="font-heading text-base font-bold text-brand-dark">
              Payment
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Booking #
              {pendingPayment.appointment?.appointmentCode ||
                pendingPayment.paymentReference ||
                pendingPayment.id?.slice(0, 8) ||
                "—"}
            </p>
            <p className="mt-3 text-2xl font-bold text-brand-dark">
              {pendingPayment.currency || "$"}
              {Number(pendingPayment.amount || 0).toFixed(2)}
            </p>
            <Badge
              className="mt-3"
              variant={
                ["PAID", "VERIFIED", "SUCCESS", "COMPLETED"].includes(
                  String(pendingPayment.status || "").toUpperCase()
                )
                  ? "success"
                  : "secondary"
              }
            >
              {["PAID", "VERIFIED", "SUCCESS", "COMPLETED"].includes(
                String(pendingPayment.status || "").toUpperCase()
              )
                ? "Payment Verified"
                : "Payment Pending"}
            </Badge>
            <Button
              className="mt-4 h-9 rounded-xl"
              variant="outline"
              onClick={() => navigate("/dashboard?section=payments")}
            >
              {["PAID", "VERIFIED", "SUCCESS", "COMPLETED"].includes(
                String(pendingPayment.status || "").toUpperCase()
              )
                ? "View Payment"
                : "Enter Payment Verification Code"}
            </Button>
          </article>
        ) : (
          <article className="rounded-2xl border border-dashed border-blue-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="font-heading text-base font-bold text-brand-dark">
              Payment
            </h2>
            <p className="mt-3 text-sm text-muted-foreground">
              No payment needs your attention right now.
            </p>
            <Button
              className="mt-4 h-9 rounded-xl"
              variant="outline"
              onClick={() => navigate("/dashboard?section=payments")}
            >
              Open Payments
            </Button>
          </article>
        )}
      </section>

      {/* 8 + 9. Daily Check-in (collapsed) */}
      <section className="rounded-2xl border border-blue-100 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setCheckInOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left sm:px-5"
        >
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-base font-bold text-brand-dark">
                Daily Check-in
              </h2>
              <Badge variant="secondary" className="text-[10px]">
                Manual
              </Badge>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              How are you feeling today?
            </p>
          </div>
          <span className="text-xs font-semibold text-primary">
            {checkInOpen ? "Hide" : "Open"}
          </span>
        </button>
        {checkInOpen ? (
          <div className="border-t border-blue-50 px-4 pb-4 sm:px-5 sm:pb-5">
            <DailyHealthPanel compact checkInOnly />
          </div>
        ) : null}
      </section>
    </div>
  )
}

function HealthBar({
  label,
  value,
  pct,
}: {
  label: string
  value: string
  pct: number
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-brand-dark">{label}</span>
        <span className="text-muted-foreground">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-blue-50">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function RingStat({
  label,
  value,
  pct,
  color,
}: {
  label: string
  value: string
  pct: number
  color: string
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative h-16 w-16">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(${color} ${pct}%, #E8EEF7 0)`,
            mask: "radial-gradient(farthest-side, transparent calc(100% - 8px), #000 calc(100% - 7px))",
            WebkitMask:
              "radial-gradient(farthest-side, transparent calc(100% - 8px), #000 calc(100% - 7px))",
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center px-1">
          <p className="font-heading text-[11px] font-bold leading-tight text-brand-dark">
            {value}
          </p>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
        {label}
      </p>
    </div>
  )
}

function RecordStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-blue-50 bg-slate-50/70 px-3 py-3 text-center">
      <p className="font-heading text-lg font-bold text-brand-dark">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}
