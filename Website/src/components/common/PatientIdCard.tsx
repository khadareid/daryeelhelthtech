import { useMemo, useState } from "react"
import { motion } from "framer-motion"
import { Eye, EyeOff, FlipHorizontal2, Printer, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { env } from "@/config/env"
import { siteConfig } from "@/config/site"
import { useGetMyProfileQuery } from "@/Redex/service/users/UsersApi"
import {
  useGetEmergencyCardQuery,
  useListChronicConditionsQuery,
  useListDiagnosesQuery,
  useListEmergencyContactsQuery,
} from "@/Redex/service/health/HealthApi"

type Props = {
  healthId?: string | null
  className?: string
  compact?: boolean
  /** Optional overrides — full card prefers live authenticated profile */
  fullName?: string | null
  dateOfBirth?: string | Date | null
  bloodGroup?: string | null
  emergencyContact?: string | null
  allergies?: string | null
  photoUrl?: string | null
  gender?: string | null
}

const MISSING = "Not provided"
const CARD_HEIGHT = "h-[420px] sm:h-[400px]"

function maskHealthId(id: string) {
  const raw = String(id || "").trim()
  if (!raw) return "DYL-••••"
  const body = raw.replace(/^DYL-/i, "")
  const last4 = body.slice(-4) || "••••"
  return `DYL-••••${last4}`
}

function fmtDate(d?: string | Date | null) {
  if (!d) return MISSING
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return MISSING
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function fmtGender(g?: string | null) {
  if (!g) return MISSING
  const v = String(g).replace(/_/g, " ").toLowerCase()
  return v.charAt(0).toUpperCase() + v.slice(1)
}

function fmtBlood(b?: string | null) {
  if (!b) return MISSING
  const v = String(b).replace(/_/g, " ").trim()
  if (!v || v.toUpperCase() === "UNKNOWN") return MISSING
  return v
}

function valueOr(v?: string | null, empty = MISSING) {
  const s = String(v || "").trim()
  return s || empty
}

function initials(name?: string | null) {
  const first = String(name || "")
    .trim()
    .charAt(0)
  return first ? first.toUpperCase() : "D"
}

function verifyUrl(cardNumber: string) {
  const base =
    env.websiteUrl ||
    (typeof window !== "undefined" ? window.location.origin : siteConfig.url)
  return `${base.replace(/\/$/, "")}/verify/health-id/${encodeURIComponent(cardNumber)}`
}

function qrImageUrl(url: string) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=8&data=${encodeURIComponent(url)}`
}

function DaryeelMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white shadow-inner",
        className
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
        <path d="M13 2L4.5 13.5H11L10 22L19 10H12.5L13 2Z" />
      </svg>
    </span>
  )
}

function Field({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 truncate text-sm font-semibold text-[#0B3D91]",
          mono && "font-mono tracking-wide"
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function QrBlock({
  qrSrc,
  label,
}: {
  qrSrc?: string | null
  label: string
}) {
  return (
    <div className="mx-auto flex w-[132px] shrink-0 flex-col items-center rounded-2xl border border-[#D6E6FF] bg-[#F5F9FF] p-2.5 sm:mx-0">
      {qrSrc ? (
        <img
          src={qrSrc}
          alt={label}
          className="h-[112px] w-[112px] rounded-lg bg-white p-1"
        />
      ) : (
        <div className="flex h-[112px] w-[112px] items-center justify-center rounded-lg bg-white text-center text-[10px] text-slate-400">
          Preparing secure QR…
        </div>
      )}
      <p className="mt-2 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#0B3D91]">
        {label}
      </p>
    </div>
  )
}

export function PatientIdCard({
  healthId: healthIdProp,
  className,
  compact,
  fullName: fullNameProp,
  dateOfBirth: dobProp,
  bloodGroup: bloodProp,
  emergencyContact: emergencyProp,
  allergies: allergiesProp,
  photoUrl: photoProp,
  gender: genderProp,
}: Props) {
  const [visible, setVisible] = useState(false)
  const [flipped, setFlipped] = useState(false)

  const { data: profile } = useGetMyProfileQuery(undefined, { skip: compact })
  const { data: card } = useGetEmergencyCardQuery(undefined, { skip: compact })
  const { data: contacts = [] } = useListEmergencyContactsQuery(undefined, {
    skip: compact,
  })
  const { data: conditions = [] } = useListChronicConditionsQuery(undefined, {
    skip: compact,
  })
  const { data: diagnoses = [] } = useListDiagnosesQuery(undefined, {
    skip: compact,
  })

  const healthId = healthIdProp || profile?.healthId || null
  const fullName = fullNameProp || profile?.fullName || "Patient"
  const photo = photoProp || profile?.avatarUrl || profile?.picture || null
  const gender = genderProp || profile?.gender || null
  const dob = dobProp || profile?.dateOfBirth || null
  const blood = fmtBlood(
    bloodProp ||
      profile?.medicalProfile?.bloodType ||
      card?.bloodType ||
      null
  )

  const memberStatus = useMemo(() => {
    if (!profile) return "Active member"
    if (profile.isSuspended) return "Suspended"
    if (profile.isActive === false) return "Inactive"
    return "Active member"
  }, [profile])

  const primaryContact = contacts.find((c) => c.isPrimary) || contacts[0]
  const emergencyContact = emergencyProp
    ? emergencyProp
    : primaryContact
      ? `${primaryContact.fullName} · ${primaryContact.phone}`
      : card?.emergencyContactName
        ? `${card.emergencyContactName}${
            card.emergencyContactPhone ? ` · ${card.emergencyContactPhone}` : ""
          }`
        : null

  const allergyText = allergiesProp || card?.allergiesSummary || null

  const conditionText = useMemo(() => {
    if (card?.conditionsSummary?.trim()) return card.conditionsSummary.trim()
    const names = [
      ...diagnoses.map((d) => d.diagnosis),
      ...conditions.map((c) => c.condition),
    ].filter(Boolean)
    return names.length ? names.slice(0, 4).join(", ") : null
  }, [card?.conditionsSummary, diagnoses, conditions])

  const cardToken = card?.cardNumber || null
  const secureVerifyUrl = cardToken ? verifyUrl(cardToken) : null
  const qrSrc = secureVerifyUrl ? qrImageUrl(secureVerifyUrl) : null

  const displayId = healthId
    ? visible
      ? healthId
      : maskHealthId(healthId)
    : MISSING

  if (compact) {
    if (!healthId) return null
    return (
      <Badge
        variant="secondary"
        className={cn(
          "inline-flex items-center gap-1.5 font-mono text-xs tracking-wide",
          className
        )}
      >
        Patient ID · {visible ? healthId : maskHealthId(healthId)}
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

  if (!healthId) {
    return (
      <div
        className={cn(
          "rounded-2xl border border-dashed border-blue-200 bg-white p-8 text-center shadow-sm",
          className
        )}
      >
        <ShieldCheck className="mx-auto h-8 w-8 text-primary" />
        <p className="mt-3 font-heading text-lg font-bold text-[#0B3D91]">
          Digital Health ID
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Your Daryeel Health ID will appear here once issued.
        </p>
      </div>
    )
  }

  return (
    <div className={cn("health-id-card space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            {siteConfig.appName}
          </p>
          <h2 className="font-heading text-lg font-bold text-[#0B3D91] sm:text-xl">
            Digital Health ID Card
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 rounded-xl"
            onClick={() => setFlipped((f) => !f)}
          >
            <FlipHorizontal2 className="mr-1.5 h-4 w-4" />
            {flipped ? "Show front" : "Show back"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 rounded-xl"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-4 w-4" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9 rounded-xl"
            aria-label={visible ? "Hide Health ID" : "Show Health ID"}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? (
              <EyeOff className="mr-1.5 h-4 w-4" />
            ) : (
              <Eye className="mr-1.5 h-4 w-4" />
            )}
            {visible ? "Hide ID" : "Reveal ID"}
          </Button>
        </div>
      </div>

      {/* Screen: equal-size flip card */}
      <div
        className={cn(
          "relative mx-auto w-full max-w-xl [perspective:1400px] print:hidden",
          CARD_HEIGHT
        )}
      >
        <motion.div
          className={cn("relative w-full", CARD_HEIGHT)}
          style={{ transformStyle: "preserve-3d" }}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* FRONT */}
          <article
            className={cn(
              "absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border border-[#146AFB]/25 bg-white shadow-[0_18px_50px_rgba(11,61,145,0.16)] [backface-visibility:hidden]",
              CARD_HEIGHT
            )}
            aria-hidden={flipped}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 bg-gradient-to-r from-[#0B3D91] to-[#146AFB] px-5 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <DaryeelMark />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-100">
                    Daryeel Health
                  </p>
                  <p className="text-sm font-bold tracking-tight sm:text-base">
                    Digital Health ID
                  </p>
                </div>
              </div>
              <Badge className="bg-white/15 text-[10px] text-white hover:bg-white/15">
                {memberStatus}
              </Badge>
            </div>

            <div className="grid flex-1 content-center gap-4 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
              <div className="mx-auto sm:mx-0">
                {photo ? (
                  <img
                    src={photo}
                    alt={fullName}
                    className="h-24 w-24 rounded-2xl object-cover ring-2 ring-[#146AFB]/20 sm:h-28 sm:w-28"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-[#E8F1FF] font-heading text-2xl font-bold text-[#0B3D91] ring-2 ring-[#146AFB]/15 sm:h-28 sm:w-28">
                    {initials(fullName)}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-3 text-center sm:text-left">
                <div>
                  <p className="font-heading text-xl font-bold tracking-tight text-[#0B3D91] sm:text-2xl">
                    {fullName}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tracking-wide text-[#146AFB]">
                    {displayId}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-left">
                  <Field label="Date of birth" value={fmtDate(dob)} />
                  <Field label="Gender" value={fmtGender(gender)} />
                  <Field label="Blood type" value={blood} />
                  <Field label="Member" value={memberStatus} />
                </dl>
              </div>

              <QrBlock qrSrc={qrSrc} label="Scan to Verify" />
            </div>

            <div className="shrink-0 border-t border-[#E8F1FF] px-5 py-3">
              <p className="text-center text-xs font-medium text-slate-600">
                Your Health, Your Priority. ❤️🩺
              </p>
            </div>
          </article>

          {/* BACK */}
          <article
            className={cn(
              "absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border border-[#146AFB]/25 bg-white shadow-[0_18px_50px_rgba(11,61,145,0.16)] [backface-visibility:hidden] [transform:rotateY(180deg)]",
              CARD_HEIGHT
            )}
            aria-hidden={!flipped}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 bg-gradient-to-r from-[#146AFB] to-[#0B3D91] px-5 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <DaryeelMark />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-100">
                    Daryeel Health
                  </p>
                  <p className="text-sm font-bold tracking-tight sm:text-base">
                    Health &amp; Emergency Information
                  </p>
                </div>
              </div>
              <ShieldCheck className="h-5 w-5 text-blue-100" />
            </div>

            <div className="grid flex-1 content-center gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
              <dl className="grid gap-3 sm:grid-cols-2">
                <Field label="Blood type" value={blood} />
                <Field
                  label="Emergency contact"
                  value={valueOr(emergencyContact)}
                />
                <div className="sm:col-span-2">
                  <Field label="Allergies" value={valueOr(allergyText)} />
                </div>
                <div className="sm:col-span-2">
                  <Field label="Conditions" value={valueOr(conditionText)} />
                </div>
              </dl>

              <QrBlock qrSrc={qrSrc} label="QR verification" />
            </div>

            <div className="shrink-0 border-t border-[#E8F1FF] px-5 py-3">
              <p className="text-center text-[11px] leading-relaxed text-slate-500">
                For identification and emergency awareness only. Verify via the
                secure QR — never share your full Health ID publicly.
              </p>
            </div>
          </article>
        </motion.div>
      </div>

      {/* Print: both faces stacked, same layout */}
      <div className="hidden print:block print:space-y-6">
        <PrintFace
          side="Front"
          fullName={fullName}
          photo={photo}
          displayId={displayId}
          memberStatus={memberStatus}
          dob={fmtDate(dob)}
          gender={fmtGender(gender)}
          blood={blood}
          qrSrc={qrSrc}
          footer="Your Health, Your Priority."
        />
        <PrintFace
          side="Back — Health & Emergency Information"
          fullName={fullName}
          photo={photo}
          displayId={displayId}
          memberStatus={memberStatus}
          dob={fmtDate(dob)}
          gender={fmtGender(gender)}
          blood={blood}
          qrSrc={qrSrc}
          emergency={valueOr(emergencyContact)}
          allergies={valueOr(allergyText)}
          conditions={valueOr(conditionText)}
          footer="For identification and emergency awareness only."
          back
        />
      </div>
    </div>
  )
}

function PrintFace({
  side,
  fullName,
  photo,
  displayId,
  memberStatus,
  dob,
  gender,
  blood,
  qrSrc,
  emergency,
  allergies,
  conditions,
  footer,
  back,
}: {
  side: string
  fullName: string
  photo?: string | null
  displayId: string
  memberStatus: string
  dob: string
  gender: string
  blood: string
  qrSrc?: string | null
  emergency?: string
  allergies?: string
  conditions?: string
  footer: string
  back?: boolean
}) {
  return (
    <article className="h-[400px] overflow-hidden rounded-[18px] border border-[#146AFB]/30 bg-white">
      <div className="flex items-center justify-between bg-[#0B3D91] px-5 py-3 text-white">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-blue-100">
            Daryeel Health
          </p>
          <p className="font-bold">{side}</p>
        </div>
        <p className="text-xs">{memberStatus}</p>
      </div>
      <div className="grid h-[calc(400px-3.25rem-2.5rem)] content-center gap-4 p-5 sm:grid-cols-[auto_1fr_auto]">
        {photo ? (
          <img
            src={photo}
            alt=""
            className="h-24 w-24 rounded-xl object-cover"
          />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-[#E8F1FF] text-xl font-bold text-[#0B3D91]">
            {initials(fullName)}
          </div>
        )}
        <div className="space-y-2">
          <p className="text-xl font-bold text-[#0B3D91]">{fullName}</p>
          <p className="font-mono text-sm font-semibold text-[#146AFB]">
            {displayId}
          </p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {!back ? (
              <>
                <p>
                  <span className="text-slate-500">DOB: </span>
                  {dob}
                </p>
                <p>
                  <span className="text-slate-500">Gender: </span>
                  {gender}
                </p>
                <p>
                  <span className="text-slate-500">Blood: </span>
                  {blood}
                </p>
              </>
            ) : (
              <>
                <p>
                  <span className="text-slate-500">Blood: </span>
                  {blood}
                </p>
                <p className="col-span-2">
                  <span className="text-slate-500">Emergency: </span>
                  {emergency}
                </p>
                <p className="col-span-2">
                  <span className="text-slate-500">Allergies: </span>
                  {allergies}
                </p>
                <p className="col-span-2">
                  <span className="text-slate-500">Conditions: </span>
                  {conditions}
                </p>
              </>
            )}
          </div>
        </div>
        {qrSrc ? (
          <img src={qrSrc} alt="" className="h-28 w-28 rounded-lg border p-1" />
        ) : null}
      </div>
      <p className="border-t border-[#E8F1FF] px-5 py-2 text-center text-xs text-slate-600">
        {footer}
      </p>
    </article>
  )
}
