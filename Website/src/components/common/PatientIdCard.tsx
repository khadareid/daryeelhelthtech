import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type Props = {
  healthId?: string | null
  className?: string
  compact?: boolean
  fullName?: string | null
  dateOfBirth?: string | Date | null
  bloodGroup?: string | null
  emergencyContact?: string | null
  allergies?: string | null
}

function maskHealthId(id: string) {
  if (id.length <= 4) return "••••"
  return `${"•".repeat(Math.min(10, id.length - 4))}${id.slice(-4)}`
}

function fmtDate(d?: string | Date | null) {
  if (!d) return "—"
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString()
}

export function PatientIdCard({
  healthId,
  className,
  compact,
  fullName,
  dateOfBirth,
  bloodGroup,
  emergencyContact,
  allergies,
}: Props) {
  const [visible, setVisible] = useState(false)

  if (!healthId) return null

  const display = visible ? healthId : maskHealthId(healthId)
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
    healthId
  )}`

  if (compact) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "inline-flex items-center gap-1.5 font-mono text-xs tracking-wide",
          className
        )}
      >
        Patient ID · {display}
        <button
          type="button"
          className="rounded p-0.5 text-muted-foreground hover:text-primary"
          aria-label={visible ? "Hide Health ID" : "Show Health ID"}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setVisible((v) => !v)
          }}
        >
          {visible ? (
            <EyeOff className="h-3 w-3" />
          ) : (
            <Eye className="h-3 w-3" />
          )}
        </button>
      </Badge>
    )
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-primary/20 bg-white shadow-[0_12px_40px_rgba(20,106,251,0.12)]",
        className
      )}
    >
      <div className="flex items-center justify-between bg-gradient-to-r from-[#146AFB] to-[#0B3D91] px-5 py-3 text-white">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-100">
            Daryeel Health
          </p>
          <p className="text-sm font-bold">Digital Health ID Card</p>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
          aria-label={visible ? "Hide Health ID" : "Show Health ID"}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0 space-y-2">
          <p className="text-lg font-bold tracking-tight text-brand-dark">
            {fullName || "Patient"}
          </p>
          <p className="font-mono text-sm font-semibold tracking-wide text-primary">
            Health ID: {display}
          </p>
          <dl className="grid gap-1.5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Date of birth
              </dt>
              <dd className="font-medium text-brand-dark">{fmtDate(dateOfBirth)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Blood group
              </dt>
              <dd className="font-medium text-brand-dark">{bloodGroup || "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Emergency contact
              </dt>
              <dd className="font-medium text-brand-dark">
                {emergencyContact || "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Allergies
              </dt>
              <dd className="font-medium text-brand-dark">{allergies || "—"}</dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl border border-blue-100 bg-[#F5F9FF] p-3">
          <img
            src={qr}
            alt="Health ID QR code"
            className="h-[120px] w-[120px] rounded-md bg-white p-1"
          />
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-primary">
            Scan Health ID
          </p>
        </div>
      </div>
    </div>
  )
}
