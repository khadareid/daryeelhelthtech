import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { formatDistanceToNow } from "date-fns"
import {
  ArrowLeft,
  Bell,
  BellOff,
  Calendar,
  CheckCheck,
  CreditCard,
  Hospital,
  KeyRound,
  Search,
  Shield,
  Stethoscope,
} from "lucide-react"
import { toast } from "sonner"
import {
  useListNotificationsQuery,
  useMarkAllAsReadMutation,
  useMarkAsReadMutation,
} from "@/Redex/service/notifications/NotificationsApi"
import type { Notification } from "@/Redex/types/Types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { siteConfig } from "@/config/site"

type FilterTab = "all" | "unread" | "read"

type NotifData = {
  kind?: string
  code?: string | number
  healthId?: string
  purpose?: string
  expiresAt?: string
  expiresInMinutes?: number
  hospitalName?: string
  brand?: string
  section?: string
}

function asData(raw: unknown): NotifData {
  if (!raw || typeof raw !== "object") return {}
  return raw as NotifData
}

function notifId(n: Notification) {
  return String(n.id || n.notificationid || "")
}

function categoryOf(n: Notification) {
  const kind = String(asData(n.data).kind || "").toUpperCase()
  const type = String(n.type || "").toUpperCase()
  const title = String(n.title || "").toLowerCase()
  const body = String(n.body || "").toLowerCase()

  if (kind === "IDENTITY_CODE" || asData(n.data).code) return "identity"
  if (
    kind.includes("HOSPITAL") ||
    title.includes("hospital") ||
    body.includes("hospital")
  )
    return "hospital"
  if (type.includes("PAYMENT") || title.includes("payment")) return "payment"
  if (type.includes("APPOINTMENT") || title.includes("appointment"))
    return "appointment"
  if (type.includes("CONSULTATION") || title.includes("doctor")) return "doctor"
  return "system"
}

function iconFor(cat: ReturnType<typeof categoryOf>) {
  switch (cat) {
    case "identity":
      return KeyRound
    case "hospital":
      return Hospital
    case "payment":
      return CreditCard
    case "appointment":
      return Calendar
    case "doctor":
      return Stethoscope
    default:
      return Shield
  }
}

function toneFor(cat: ReturnType<typeof categoryOf>) {
  switch (cat) {
    case "identity":
      return {
        chip: "bg-amber-50 text-amber-800 ring-amber-200",
        icon: "bg-amber-50 text-amber-700",
        accent: "border-l-amber-500",
      }
    case "hospital":
      return {
        chip: "bg-sky-50 text-sky-800 ring-sky-200",
        icon: "bg-sky-50 text-sky-700",
        accent: "border-l-sky-500",
      }
    case "payment":
      return {
        chip: "bg-emerald-50 text-emerald-800 ring-emerald-200",
        icon: "bg-emerald-50 text-emerald-700",
        accent: "border-l-emerald-500",
      }
    case "appointment":
      return {
        chip: "bg-violet-50 text-violet-800 ring-violet-200",
        icon: "bg-violet-50 text-violet-700",
        accent: "border-l-violet-500",
      }
    case "doctor":
      return {
        chip: "bg-indigo-50 text-indigo-800 ring-indigo-200",
        icon: "bg-indigo-50 text-indigo-700",
        accent: "border-l-indigo-500",
      }
    default:
      return {
        chip: "bg-blue-50 text-blue-800 ring-blue-200",
        icon: "bg-primary/10 text-primary",
        accent: "border-l-primary",
      }
  }
}

function labelFor(cat: ReturnType<typeof categoryOf>) {
  switch (cat) {
    case "identity":
      return "Identity code"
    case "hospital":
      return "Hospital"
    case "payment":
      return "Payment"
    case "appointment":
      return "Appointment"
    case "doctor":
      return "Doctor"
    default:
      return "System"
  }
}

function relativeTime(iso?: string) {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  try {
    return formatDistanceToNow(d, { addSuffix: true })
  } catch {
    return d.toLocaleString()
  }
}

export function NotificationsCenter() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<FilterTab>("all")
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Notification | null>(null)

  const { data = [], isLoading, isError, refetch, isFetching } =
    useListNotificationsQuery({ limit: 60 }, { pollingInterval: 30_000 })
  const [markOne, { isLoading: markingOne }] = useMarkAsReadMutation()
  const [markAll, { isLoading: markingAll }] = useMarkAllAsReadMutation()

  const unread = useMemo(() => data.filter((n) => !n.isRead).length, [data])
  const readCount = data.length - unread

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.filter((n) => {
      if (tab === "unread" && n.isRead) return false
      if (tab === "read" && !n.isRead) return false
      if (!q) return true
      const hay = `${n.title || ""} ${n.body || ""} ${n.type || ""}`.toLowerCase()
      return hay.includes(q)
    })
  }, [data, tab, query])

  const openNotification = async (n: Notification) => {
    setSelected(n)
    if (n.isRead) return
    try {
      await markOne(notifId(n)).unwrap()
      void refetch()
    } catch {
      /* keep dialog open even if mark fails */
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAll().unwrap()
      toast.success("All notifications marked as read")
      void refetch()
    } catch (err: unknown) {
      toast.error(
        (err as { data?: { message?: string } })?.data?.message ||
          "Could not mark all as read"
      )
    }
  }

  const selectedData = asData(selected?.data)
  const selectedCat = selected ? categoryOf(selected) : "system"

  return (
    <div className="space-y-5">
      {/* Hero */}
      <section className="overflow-hidden rounded-2xl border border-blue-100/80 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#0B3D91] to-[#146AFB] px-4 py-4 text-white sm:px-5 sm:py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium text-blue-50 transition hover:bg-white/20"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to home
              </button>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-100">
                {siteConfig.appName}
              </p>
              <h1 className="mt-1 font-heading text-xl font-bold tracking-tight sm:text-2xl">
                Notifications
              </h1>
              <p className="mt-1 max-w-lg text-sm text-blue-50/95">
                Hospital requests, identity codes, appointments, and payments —
                all in one clear inbox.
              </p>
            </div>
            {unread > 0 ? (
              <Button
                size="sm"
                variant="secondary"
                className="h-9 rounded-xl bg-white text-primary hover:bg-blue-50"
                disabled={markingAll}
                onClick={() => void handleMarkAll()}
              >
                <CheckCheck className="mr-1.5 h-4 w-4" />
                {markingAll ? "Updating…" : "Mark all read"}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-blue-50 border-t border-blue-50">
          <Stat label="Unread" value={unread} emphasize />
          <Stat label="Read" value={Math.max(0, readCount)} />
          <Stat label="Total" value={data.length} />
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-blue-100/80 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search alerts…"
              className="h-10 rounded-xl border-blue-100 pl-9"
            />
          </div>
          <div className="flex rounded-xl border border-blue-100 bg-brand-light/40 p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "read", label: "Read" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm",
                  tab === item.id
                    ? "bg-white text-primary shadow-sm"
                    : "text-muted-foreground hover:text-brand-dark"
                )}
              >
                {item.label}
                {item.id === "unread" && unread > 0 ? (
                  <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] text-white">
                    {unread}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : null}

      {isError ? (
        <div className="rounded-2xl border border-rose-100 bg-white px-5 py-10 text-center shadow-sm">
          <Bell className="mx-auto h-10 w-10 text-rose-400" />
          <h3 className="mt-3 font-heading text-lg font-bold text-brand-dark">
            Couldn’t load notifications
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Check your connection and try again.
          </p>
          <Button
            className="mt-4 h-9 rounded-xl"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && filtered.length === 0 ? (
        <div className="rounded-2xl border border-blue-100 bg-white px-5 py-12 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-primary">
            <BellOff className="h-6 w-6" />
          </span>
          <h3 className="mt-4 font-heading text-lg font-bold text-brand-dark">
            You’re all caught up
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            When a hospital sends a request or an identity code, it will appear
            here instantly.
          </p>
        </div>
      ) : null}

      {!isLoading && !isError && filtered.length > 0 ? (
        <ul className="space-y-2.5">
          {filtered.map((n) => {
            const cat = categoryOf(n)
            const Icon = iconFor(cat)
            const tone = toneFor(cat)
            const dataObj = asData(n.data)
            const code = dataObj.code != null ? String(dataObj.code) : null

            return (
              <li key={notifId(n)}>
                <button
                  type="button"
                  onClick={() => void openNotification(n)}
                  className={cn(
                    "group w-full rounded-2xl border bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
                    n.isRead
                      ? "border-blue-50/90 opacity-90"
                      : cn("border-blue-100 border-l-4", tone.accent)
                  )}
                >
                  <div className="flex items-start gap-3 p-4 sm:gap-4">
                    <span
                      className={cn(
                        "mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                        tone.icon
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={cn(
                            "truncate text-sm font-semibold sm:text-[15px]",
                            n.isRead ? "text-muted-foreground" : "text-brand-dark"
                          )}
                        >
                          {n.title || "Notification"}
                        </p>
                        {!n.isRead ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                        ) : null}
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                            tone.chip
                          )}
                        >
                          {labelFor(cat)}
                        </span>
                      </div>

                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        {n.body || "—"}
                      </p>

                      {code ? (
                        <div className="mt-2.5 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-2.5 py-1.5">
                          <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                          <span className="text-[11px] font-medium text-amber-800">
                            Identity code
                          </span>
                          <span className="font-mono text-sm font-bold tracking-[0.2em] text-amber-950">
                            {String(code).padStart(4, "0").slice(0, 4)}
                          </span>
                        </div>
                      ) : null}

                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {relativeTime(n.createdAt)}
                        {dataObj.healthId
                          ? ` · Health ID ${dataObj.healthId}`
                          : ""}
                      </p>
                    </div>

                    {!n.isRead ? (
                      <Badge
                        variant="secondary"
                        className="shrink-0 text-[10px]"
                      >
                        New
                      </Badge>
                    ) : null}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}

      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
      >
        <DialogContent className="max-w-md rounded-2xl sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="pr-6 text-left font-heading text-brand-dark">
              {selected?.title || "Notification"}
            </DialogTitle>
            <DialogDescription className="text-left">
              {selected?.createdAt
                ? new Date(selected.createdAt).toLocaleString()
                : "Daryeel Health alert"}
            </DialogDescription>
          </DialogHeader>

          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{labelFor(selectedCat)}</Badge>
                <Badge variant={selected.isRead ? "secondary" : "default"}>
                  {selected.isRead || markingOne ? "Read" : "Unread"}
                </Badge>
              </div>

              {selectedData.code != null ? (
                <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700">
                    Enter at the hospital
                  </p>
                  <div className="mt-3 flex gap-2">
                    {String(selectedData.code)
                      .padStart(4, "0")
                      .slice(0, 4)
                      .split("")
                      .map((d, i) => (
                        <span
                          key={`${d}-${i}`}
                          className="flex h-12 w-10 items-center justify-center rounded-xl border-2 border-amber-300 bg-white font-mono text-xl font-bold text-brand-dark"
                        >
                          {d}
                        </span>
                      ))}
                  </div>
                  {selectedData.expiresAt ? (
                    <p className="mt-2 text-xs text-amber-800/80">
                      Expires {relativeTime(selectedData.expiresAt)}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-dark">
                {selected.body || "—"}
              </p>

              <div className="flex flex-wrap gap-2">
                {selectedCat === "hospital" ? (
                  <Button
                    className="h-9 rounded-xl"
                    onClick={() => {
                      setSelected(null)
                      navigate("/dashboard?section=healthcare")
                    }}
                  >
                    Open hospital requests
                  </Button>
                ) : null}
                {selectedCat === "identity" ? (
                  <Button
                    className="h-9 rounded-xl"
                    onClick={() => {
                      setSelected(null)
                      navigate("/dashboard")
                    }}
                  >
                    View on dashboard
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  className="h-9 rounded-xl"
                  onClick={() => setSelected(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({
  label,
  value,
  emphasize,
}: {
  label: string
  value: number
  emphasize?: boolean
}) {
  return (
    <div className="px-3 py-3 text-center sm:px-4 sm:py-3.5">
      <p
        className={cn(
          "text-lg font-bold sm:text-xl",
          emphasize ? "text-primary" : "text-brand-dark"
        )}
      >
        {value}
      </p>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
    </div>
  )
}
