import { useMemo, useState } from "react"
import { KeyRound, X } from "lucide-react"
import { useGetIdentityCodesQuery } from "@/Redex/service/healthcare/HealthcareApi"
import { useListNotificationsQuery } from "@/Redex/service/notifications/NotificationsApi"
import { cn } from "@/lib/utils"

type CodeRow = {
  code: string
  expiresAt?: string
  healthId?: string
  purpose?: string
}

function minutesLeft(expiresAt?: string) {
  if (!expiresAt) return null
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (!Number.isFinite(ms) || ms <= 0) return 0
  return Math.max(1, Math.ceil(ms / 60_000))
}

function fromNotificationData(data: unknown): CodeRow | null {
  if (!data || typeof data !== "object") return null
  const d = data as Record<string, unknown>
  const code = String(d.code || "").trim()
  if (!/^\d{4}$/.test(code)) return null
  const kind = String(d.kind || "").toUpperCase()
  if (kind && kind !== "IDENTITY_CODE") return null
  return {
    code,
    expiresAt: d.expiresAt ? String(d.expiresAt) : undefined,
    healthId: d.healthId ? String(d.healthId) : undefined,
    purpose: d.purpose ? String(d.purpose) : "HOSPITAL_CONNECTION",
  }
}

function useActiveIdentityCode() {
  const { data: apiCodes = [], isLoading: loadingCodes } =
    useGetIdentityCodesQuery(undefined, {
      pollingInterval: 15_000,
    })

  const { data: notifications = [], isLoading: loadingNotes } =
    useListNotificationsQuery(
      { limit: 40 },
      { pollingInterval: 20_000 }
    )

  const active = useMemo(() => {
    const fromApi = apiCodes.find((row) => {
      const left = minutesLeft(row.expiresAt)
      return Boolean(row.code) && left !== 0
    })
    if (fromApi?.code) {
      return {
        code: String(fromApi.code),
        expiresAt: fromApi.expiresAt,
        healthId: fromApi.healthId,
        purpose: fromApi.purpose,
      } satisfies CodeRow
    }

    for (const n of notifications) {
      const row = fromNotificationData(n.data)
      if (!row) continue
      const left = minutesLeft(row.expiresAt)
      if (row.expiresAt && left === 0) continue
      return row
    }

    for (const n of notifications) {
      const m = String(n.body || "").match(
        /(?:verification code is[:\s]+|code is[:\s]+)(\d{4})\b/i
      )
      if (!m) continue
      const title = String(n.title || "").toLowerCase()
      if (
        !title.includes("verification") &&
        !title.includes("4-digit") &&
        !String(n.body || "").toLowerCase().includes("identity")
      ) {
        continue
      }
      return {
        code: m[1],
        healthId: undefined,
        purpose: "HOSPITAL_CONNECTION",
      }
    }

    return null
  }, [apiCodes, notifications])

  return {
    active,
    loading: loadingCodes && loadingNotes,
  }
}

/** Tiny strip for inside the Daryeel Health header */
export function IdentityCodeBanner({
  className,
  embedded = false,
}: {
  className?: string
  /** Render inside Daryeel Health header (compact inline) */
  embedded?: boolean
}) {
  const [hidden, setHidden] = useState(false)
  const { active, loading } = useActiveIdentityCode()

  if (loading || !active || hidden) return null

  const left = minutesLeft(active.expiresAt)
  const digits = String(active.code).padStart(4, "0").slice(0, 4)

  if (embedded) {
    return (
      <div
        className={cn(
          "mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1.5",
          className
        )}
        data-testid="identity-code-banner"
      >
        <KeyRound className="h-3 w-3 shrink-0 text-blue-100" />
        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
          Code
        </span>
        <div className="flex items-center gap-0.5">
          {digits.split("").map((digit, i) => (
            <span
              key={`${digit}-${i}`}
              className="flex h-6 w-5 items-center justify-center rounded bg-white font-mono text-xs font-bold text-[#0B3D91]"
            >
              {digit}
            </span>
          ))}
        </div>
        {left != null ? (
          <span className="text-[10px] text-blue-100/90">{left}m</span>
        ) : null}
        <button
          type="button"
          className="ml-auto flex h-5 w-5 items-center justify-center rounded text-blue-100/80 hover:bg-white/10 hover:text-white"
          aria-label="Hide identity code"
          onClick={() => setHidden(true)}
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    )
  }

  return (
    <section
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-white px-3 py-2 shadow-sm",
        className
      )}
      data-testid="identity-code-banner"
    >
      <KeyRound className="h-3.5 w-3.5 text-primary" />
      <span className="text-[11px] font-semibold text-brand-dark">
        Identity code
      </span>
      <div className="flex items-center gap-1">
        {digits.split("").map((digit, i) => (
          <span
            key={`${digit}-${i}`}
            className="flex h-7 w-6 items-center justify-center rounded-md border border-primary/25 bg-brand-light font-mono text-sm font-bold text-brand-dark"
          >
            {digit}
          </span>
        ))}
      </div>
      {left != null ? (
        <span className="text-[10px] text-muted-foreground">{left}m left</span>
      ) : null}
      <button
        type="button"
        className="ml-auto text-muted-foreground hover:text-brand-dark"
        aria-label="Hide identity code"
        onClick={() => setHidden(true)}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </section>
  )
}
