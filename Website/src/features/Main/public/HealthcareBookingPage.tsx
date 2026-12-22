import { FormEvent, useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { useSelector } from "react-redux"
import { toast } from "sonner"
import {
  ArrowLeft,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Eye,
  Printer,
  Wallet,
} from "lucide-react"
import {
  departmentIdOf,
  doctorCurrencyOf,
  doctorFeeOf,
  doctorIdOf,
  doctorNameOf,
  doctorSpecialtyOf,
  hospitalIdOf,
  hospitalNameOf,
  availabilityStatusLabel,
  formatNextAvailable,
  normalizeAvailabilitySlots,
  useCreateAppointmentMutation,
  useGetDepartmentsQuery,
  useGetDoctorAvailabilityQuery,
  useGetHospitalDoctorsQuery,
  useGetHospitalsQuery,
  type HealthcareAppointment,
} from "@/Redex/service/healthcare/HealthcareApi"
import { useCreatePaymentMutation } from "@/Redex/service/care/CareApi"
import { RootState } from "@/Redex/store/store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { PayInvoiceDialog } from "@/components/payments/PayInvoiceDialog"
import { siteConfig } from "@/config/site"
import {
  BOOKING_TIME_SLOTS,
  isSlotInPast,
  nextBookingDays,
  toDateInputValue,
} from "@/lib/bookingSlots"
import {
  LOCAL_PAY_METHODS,
  localPayLabel,
  type InvoiceDraft,
} from "@/lib/payments"
import { cn } from "@/lib/utils"

type Step =
  | "hospital"
  | "department"
  | "doctor"
  | "date"
  | "time"
  | "confirm"
  | "success"

const STEPS: Step[] = [
  "hospital",
  "department",
  "doctor",
  "date",
  "time",
  "confirm",
]

const STEP_LABELS: Record<Exclude<Step, "success">, string> = {
  hospital: "Hospital",
  department: "Department",
  doctor: "Doctor",
  date: "Date",
  time: "Time",
  confirm: "Confirm",
}

function formatSlotLabel(raw: string): string {
  if (/AM|PM/i.test(raw) && !raw.includes("T")) return raw
  const d = new Date(raw)
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  }
  const m = raw.match(/(\d{1,2}:\d{2})/)
  return m ? m[1] : raw
}

function slotToIso(dateStr: string, slotRaw: string): string {
  // SaaS availability already returns absolute ISO (EAT-based)
  if (slotRaw.includes("T") || /^\d{4}-\d{2}-\d{2}/.test(slotRaw)) {
    const d = new Date(slotRaw)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  // Fallback clinic labels → East Africa (UTC+3), matching SaaS windows
  if (/AM|PM/i.test(slotRaw)) {
    const { h, m } = (() => {
      const match = slotRaw.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
      if (!match) return { h: 8, m: 0 }
      let hour = Number(match[1])
      const minute = Number(match[2])
      const ampm = (match[3] || "").toUpperCase()
      if (ampm === "PM" && hour < 12) hour += 12
      if (ampm === "AM" && hour === 12) hour = 0
      return { h: hour, m: minute }
    })()
    const hh = String(h).padStart(2, "0")
    const mm = String(m).padStart(2, "0")
    return new Date(`${dateStr}T${hh}:${mm}:00+03:00`).toISOString()
  }
  const time = slotRaw.match(/(\d{1,2}:\d{2})/)?.[1]
  if (time) {
    return new Date(`${dateStr}T${time}:00+03:00`).toISOString()
  }
  return new Date(`${dateStr}T08:00:00+03:00`).toISOString()
}

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `ht-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

type Props = {
  /** When true, render inside the patient dashboard (no public home chrome). */
  embedded?: boolean
}

export default function HealthcareBookingPage({ embedded = false }: Props) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const session = useSelector((s: RootState) => s.userInfo)
  const signedIn = Boolean(session.isAuthenticated && session.userId)
  const hospitalsPath = embedded
    ? "/dashboard?section=hospitals"
    : "/hospitals"
  const visitsPath = "/dashboard?section=healthcare&tab=hospitals"
  const bookBase = embedded ? "/dashboard?section=book" : "/healthcare/book"

  const [hospitalId, setHospitalId] = useState(params.get("hospitalId") || "")
  const [department, setDepartment] = useState(params.get("department") || "")
  const [departmentId, setDepartmentId] = useState("")
  const [doctorId, setDoctorId] = useState(params.get("doctorId") || "")
  const days = useMemo(() => nextBookingDays(14), [])
  const [dayIndex, setDayIndex] = useState(0)
  const [slot, setSlot] = useState("")
  const [reason, setReason] = useState("")
  const [consent, setConsent] = useState(false)
  const [payMethod, setPayMethod] = useState<"later" | "zaad" | "edahab">(
    "later"
  )
  const [payPhone, setPayPhone] = useState("")
  const [invoice, setInvoice] = useState<InvoiceDraft | null>(null)
  const [paid, setPaid] = useState(false)
  const [step, setStep] = useState<Step>(() => {
    if (params.get("doctorId") && params.get("hospitalId")) return "date"
    if (params.get("hospitalId")) return "department"
    return "hospital"
  })
  const [created, setCreated] = useState<HealthcareAppointment | null>(null)

  const selectedDate = toDateInputValue(days[dayIndex])

  const { data: hospitals = [], isLoading: hospitalsLoading } =
    useGetHospitalsQuery({ limit: 60 })
  const { data: departments = [] } = useGetDepartmentsQuery(hospitalId, {
    skip: !hospitalId,
  })
  const { data: doctors = [], isLoading: doctorsLoading } =
    useGetHospitalDoctorsQuery(
      {
        hospitalId,
        department: department || undefined,
        limit: 60,
      },
      { skip: !hospitalId }
    )
  const { data: availability, isFetching: availLoading } =
    useGetDoctorAvailabilityQuery(
      { doctorId, date: selectedDate },
      { skip: !doctorId || !selectedDate || (step !== "time" && step !== "confirm") }
    )

  const [createAppt, { isLoading: booking }] = useCreateAppointmentMutation()
  const [createPayment, { isLoading: paying }] = useCreatePaymentMutation()

  const selectedHospital = hospitals.find(
    (h) => hospitalIdOf(h) === hospitalId
  )
  const selectedDoctor = doctors.find((d) => doctorIdOf(d) === doctorId)
  const fee = doctorFeeOf(selectedDoctor)
  const hasFee = fee > 0
  const currency = doctorCurrencyOf(selectedDoctor)
  const feeLabel = hasFee ? `${currency} ${fee.toFixed(2)}` : "Free"
  const payMethodLabel =
    payMethod === "later"
      ? "Pay later"
      : LOCAL_PAY_METHODS.find((m) => m.id === payMethod)?.label ||
        payMethod.toUpperCase()

  function bookingInvoice(
    appt: HealthcareAppointment,
    amount: number,
    curr: string
  ): InvoiceDraft {
    return {
      appointmentId: appt.id,
      appointmentCode: appt.appointmentCode,
      doctorName: appt.doctorName || doctorNameOf(selectedDoctor) || "Doctor",
      patientName: session.name || session.email || undefined,
      scheduledAt: appt.scheduledAt,
      amount,
      currency: curr,
      reason: appt.reason || reason || undefined,
    }
  }

  function printBookingReceipt(appt: HealthcareAppointment) {
    const amount =
      Number(appt.consultationFee ?? fee) > 0
        ? `${appt.currency || currency} ${Number(appt.consultationFee ?? fee).toFixed(2)}`
        : "Free"
    const win = window.open("", "_blank", "noopener,noreferrer,width=480,height=720")
    if (!win) {
      toast.error("Pop-up blocked — allow pop-ups to print")
      return
    }
    const hospital =
      appt.facilityName ||
      (selectedHospital ? hospitalNameOf(selectedHospital) : "Hospital")
    const doctor =
      appt.doctorName ||
      (selectedDoctor ? doctorNameOf(selectedDoctor) : "Doctor")
    win.document.write(`<!doctype html><html><head><title>Booking ${appt.appointmentCode || appt.id}</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a;max-width:440px;margin:0 auto}
        .brand{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#146AFB;font-weight:700}
        h1{font-size:22px;margin:6px 0 4px}
        .sub{color:#64748b;font-size:13px;margin-bottom:16px}
        .amount{font-size:28px;font-weight:700;margin:8px 0 4px}
        .status{display:inline-block;padding:4px 10px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700}
        .box{border:1px solid #dbeafe;border-radius:16px;padding:12px 16px;margin-top:16px;background:#f8fafc}
        .row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:13px}
        .row:last-child{border-bottom:0}
        .label{color:#64748b}
        .value{font-weight:600;text-align:right}
      </style></head><body>
      <div class="brand">Daryeel Health</div>
      <h1>Hospital booking</h1>
      <p class="sub">View &amp; print · appointment request</p>
      <div class="amount">${amount}</div>
      <span class="status">${paid ? "PAID" : appt.status || "PENDING"}</span>
      <div class="box">
        <div class="row"><span class="label">Booking code</span><span class="value">${appt.appointmentCode || appt.id}</span></div>
        <div class="row"><span class="label">Hospital</span><span class="value">${hospital}</span></div>
        <div class="row"><span class="label">Doctor</span><span class="value">${doctor}</span></div>
        <div class="row"><span class="label">When</span><span class="value">${new Date(appt.scheduledAt).toLocaleString()}</span></div>
        <div class="row"><span class="label">Payment</span><span class="value">${paid ? payMethodLabel : hasFee ? "Awaiting payment" : "Free"}</span></div>
      </div>
      <script>window.onload=function(){window.print()}</script>
      </body></html>`)
    win.document.close()
  }

  const apiSlots = useMemo(
    () => normalizeAvailabilitySlots(availability),
    [availability]
  )

  const timeOptions = useMemo(() => {
    // Prefer real SaaS availability slots (ISO). Do not invent times when
    // the doctor has a schedule but no open slots on this day.
    if (apiSlots.length > 0) return apiSlots
    if (doctorId && selectedDate && !availLoading && availability) {
      return []
    }
    return BOOKING_TIME_SLOTS.filter(
      (s) => !isSlotInPast(days[dayIndex], s)
    )
  }, [
    apiSlots,
    availability,
    availLoading,
    days,
    dayIndex,
    doctorId,
    selectedDate,
  ])

  useEffect(() => {
    if (!slot && timeOptions.length > 0) {
      setSlot(timeOptions[0])
    } else if (slot && timeOptions.length > 0 && !timeOptions.includes(slot)) {
      setSlot(timeOptions[0])
    }
  }, [timeOptions, slot])

  const goNext = () => {
    const idx = STEPS.indexOf(step as Exclude<Step, "success">)
    if (idx >= 0 && idx < STEPS.length - 1) {
      setStep(STEPS[idx + 1])
    }
  }

  const goBack = () => {
    if (step === "success") {
      setCreated(null)
      setStep("confirm")
      return
    }
    const idx = STEPS.indexOf(step as Exclude<Step, "success">)
    if (idx > 0) setStep(STEPS[idx - 1])
  }

  const canProceed = () => {
    switch (step) {
      case "hospital":
        return Boolean(hospitalId)
      case "department":
        return true
      case "doctor":
        return Boolean(doctorId)
      case "date":
        return dayIndex >= 0
      case "time":
        return Boolean(slot)
      case "confirm":
        return consent && Boolean(slot) && Boolean(doctorId) && Boolean(hospitalId)
      default:
        return false
    }
  }

  const onConfirm = async (e: FormEvent) => {
    e.preventDefault()
    if (!signedIn) {
      const qs = params.toString()
      navigate("/signin", {
        state: {
          from: qs ? `${bookBase}&${qs}` : bookBase,
        },
      })
      return
    }
    if (!consent) {
      toast.error("Consent is required to share booking details with the hospital")
      return
    }
    if (!hospitalId || !doctorId || !slot) {
      toast.error("Complete all booking steps")
      return
    }
    try {
      const scheduledAt = slotToIso(selectedDate, slot)
      const feeNow = doctorFeeOf(selectedDoctor)
      const curr = doctorCurrencyOf(selectedDoctor)
      const payNote =
        feeNow > 0
          ? payMethod === "later"
            ? "Payment: pay later at hospital"
            : `Payment preferred: ${payMethod.toUpperCase()}${
                payPhone.trim() ? ` · ${payPhone.trim()}` : ""
              }`
          : undefined
      const result = await createAppt({
        hospitalId,
        tenantId: hospitalId,
        doctorId,
        departmentId: departmentId || undefined,
        department: department || undefined,
        scheduledAt,
        reason: reason || undefined,
        notes: payNote,
        consentGranted: true,
        doctorName: selectedDoctor ? doctorNameOf(selectedDoctor) : undefined,
        facilityName: selectedHospital
          ? hospitalNameOf(selectedHospital)
          : undefined,
        specialty: selectedDoctor
          ? doctorSpecialtyOf(selectedDoctor)
          : department || undefined,
        consultationFee: feeNow,
        currency: curr,
        idempotencyKey: newIdempotencyKey(),
      }).unwrap()

      setPaid(false)
      setCreated(result)
      setStep("success")

      if (feeNow > 0) {
        const draft = bookingInvoice(result, feeNow, curr)
        // Seed awaiting-payment invoice so Payments / Pay now work immediately
        try {
          await createPayment({
            appointmentId: result.id,
            amount: feeNow,
            currency: curr,
            method: "MOBILE_MONEY",
            status: "PENDING",
            provider:
              payMethod === "zaad"
                ? "ZAAD"
                : payMethod === "edahab"
                  ? "EDAHAB"
                  : "ZAAD",
            transactionId: payPhone.trim() || undefined,
          }).unwrap()
        } catch {
          // Booking already succeeded — Pay now can still create the invoice
        }
        if (payMethod !== "later") {
          setInvoice(draft)
          toast.success(`Appointment requested · pay ${curr} ${feeNow.toFixed(2)} with ${payMethodLabel}`)
        } else {
          toast.success(
            `Appointment requested · ${curr} ${feeNow.toFixed(2)} awaiting payment`
          )
        }
      } else {
        toast.success("Appointment requested")
      }
    } catch (err: unknown) {
      const message =
        (err as { data?: { message?: string }; message?: string })?.data
          ?.message ||
        (err as { message?: string })?.message ||
        "Booking failed"
      toast.error(message)
    }
  }

  const body = (
          <div className={cn(
            "rounded-3xl border border-blue-100 bg-white p-6 shadow-sm sm:p-8",
            !embedded && "mx-auto max-w-2xl"
          )}>
            {!embedded ? (
              <Button asChild variant="ghost" className="-ml-2 mb-4 w-fit text-brand-muted">
                <Link to={hospitalId ? `/hospitals/${hospitalId}` : hospitalsPath}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back
                </Link>
              </Button>
            ) : (
              <Button asChild variant="ghost" className="-ml-2 mb-3 w-fit text-brand-muted">
                <Link to={hospitalsPath}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Hospitals
                </Link>
              </Button>
            )}
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              {siteConfig.appName}
            </p>
            <h1 className="mt-2 font-heading text-2xl font-bold text-brand-dark sm:text-3xl">
              Book hospital visit
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              1 Hospital → 2 Department → 3 Doctor → 4 Date → 5 Time → 6 Confirm
              {hasFee ? " (pay if fee)" : ""}.
            </p>

            {step !== "success" ? (
              <ol className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {STEPS.map((s, i) => {
                  const active = step === s
                  const done = STEPS.indexOf(step as Exclude<Step, "success">) > i
                  return (
                    <li
                      key={s}
                      className={cn(
                        "rounded-xl border px-2 py-2 text-center",
                        active
                          ? "border-primary bg-primary text-white"
                          : done
                            ? "border-primary/30 bg-brand-light text-primary"
                            : "border-slate-100 bg-slate-50 text-slate-400"
                      )}
                    >
                      <span className="block text-[10px] font-bold tracking-wide">
                        {i + 1}
                      </span>
                      <span className="block text-[11px] font-semibold">
                        {STEP_LABELS[s as Exclude<Step, "success">]}
                      </span>
                    </li>
                  )
                })}
              </ol>
            ) : null}

            <div className="mt-6">
              {step === "hospital" ? (
                <div className="space-y-3">
                  <h2 className="font-semibold text-brand-dark">
                    1. Select hospital
                  </h2>
                  {hospitalsLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-14 animate-pulse rounded-xl bg-brand-light"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto">
                      {hospitals.map((h) => {
                        const id = hospitalIdOf(h)
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setHospitalId(id)
                              setDoctorId("")
                              setDepartment("")
                              setDepartmentId("")
                            }}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition",
                              hospitalId === id
                                ? "border-primary bg-brand-light"
                                : "border-blue-100 hover:border-primary/30"
                            )}
                          >
                            <Building2 className="h-5 w-5 shrink-0 text-primary" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-brand-dark">
                                {hospitalNameOf(h)}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {[h.city, h.country].filter(Boolean).join(", ")}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {step === "department" ? (
                <div className="space-y-3">
                  <h2 className="font-semibold text-brand-dark">
                    2. Select department
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Optional — skip if you already know your doctor.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDepartment("")
                      setDepartmentId("")
                    }}
                    className={cn(
                      "w-full rounded-xl border px-3 py-3 text-left text-sm font-medium",
                      !department
                        ? "border-primary bg-brand-light text-primary"
                        : "border-blue-100"
                    )}
                  >
                    Any department
                  </button>
                  <div className="flex flex-wrap gap-2">
                    {departments.map((d) => {
                      const name = d.name || "Department"
                      const active = department === name
                      return (
                        <button
                          key={departmentIdOf(d)}
                          type="button"
                          onClick={() => {
                            setDepartment(name)
                            setDepartmentId(departmentIdOf(d))
                            setDoctorId("")
                          }}
                          className={cn(
                            "rounded-full px-3 py-1.5 text-xs font-semibold",
                            active
                              ? "bg-primary text-white"
                              : "bg-brand-light text-brand-dark"
                          )}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              {step === "doctor" ? (
                <div className="space-y-3">
                  <h2 className="font-semibold text-brand-dark">
                    3. Select doctor
                  </h2>
                  {doctorsLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-14 animate-pulse rounded-xl bg-brand-light"
                        />
                      ))}
                    </div>
                  ) : doctors.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No doctors found for this selection.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto">
                      {doctors.map((d) => {
                        const id = doctorIdOf(d)
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setDoctorId(id)}
                            className={cn(
                              "flex w-full flex-col rounded-xl border px-3 py-3 text-left transition",
                              doctorId === id
                                ? "border-primary bg-brand-light"
                                : "border-blue-100 hover:border-primary/30"
                            )}
                          >
                            <span className="font-semibold text-brand-dark">
                              {doctorNameOf(d)}
                            </span>
                            <span className="text-xs text-primary">
                              {doctorSpecialtyOf(d)}
                              {doctorFeeOf(d) > 0
                                ? ` · ${doctorCurrencyOf(d)} ${doctorFeeOf(d).toFixed(0)}`
                                : " · Free"}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {step === "date" ? (
                <div className="space-y-3">
                  <h2 className="font-semibold text-brand-dark">4. Select date</h2>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {days.map((day, i) => (
                      <button
                        key={toDateInputValue(day)}
                        type="button"
                        onClick={() => {
                          setDayIndex(i)
                          setSlot("")
                        }}
                        className={cn(
                          "rounded-xl border px-3 py-3 text-left text-sm",
                          dayIndex === i
                            ? "border-primary bg-brand-light font-semibold text-primary"
                            : "border-blue-100"
                        )}
                      >
                        {day.toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {step === "time" ? (
                <div className="space-y-3">
                  <h2 className="font-semibold text-brand-dark">5. Select time</h2>
                  {availability?.status ? (
                    <div className="rounded-xl border border-blue-100 bg-brand-light/60 px-3 py-2 text-sm">
                      <p className="font-semibold text-brand-dark">
                        {availabilityStatusLabel(availability.status)}
                      </p>
                      {availability.reason ? (
                        <p className="text-xs text-muted-foreground">
                          {String(availability.reason)}
                        </p>
                      ) : null}
                      {(availability.workingHours || []).length > 0 ? (
                        <p className="mt-1 text-xs text-primary">
                          Hours:{" "}
                          {(availability.workingHours || [])
                            .map((w) => `${w.start}–${w.end}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                      {availability.nextAvailable ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Next available:{" "}
                          {formatNextAvailable(availability.nextAvailable)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {availLoading ? (
                    <p className="text-sm text-muted-foreground">
                      Loading availability…
                    </p>
                  ) : timeOptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No open slots for this doctor on this date
                      {availability?.status
                        ? ` (${availabilityStatusLabel(availability.status)})`
                        : ""}
                      . Try another day
                      {availability?.nextAvailable
                        ? ` — next ${formatNextAvailable(availability.nextAvailable)}`
                        : ""}
                      .
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {timeOptions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSlot(s)}
                          className={cn(
                            "rounded-xl border px-2 py-2 text-xs font-semibold",
                            slot === s
                              ? "border-primary bg-primary text-white"
                              : "border-blue-100 text-brand-dark"
                          )}
                        >
                          {formatSlotLabel(s)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {step === "confirm" ? (
                <form onSubmit={onConfirm} className="space-y-4">
                  <h2 className="font-semibold text-brand-dark">
                    6. Confirm{hasFee ? " & payment" : ""}
                  </h2>
                  <dl className="space-y-2 rounded-2xl bg-brand-light/60 p-4 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">1. Hospital</dt>
                      <dd className="font-semibold text-brand-dark">
                        {selectedHospital
                          ? hospitalNameOf(selectedHospital)
                          : hospitalId}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">2. Department</dt>
                      <dd className="font-semibold text-brand-dark">
                        {department || "Any"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">3. Doctor</dt>
                      <dd className="font-semibold text-brand-dark">
                        {selectedDoctor
                          ? doctorNameOf(selectedDoctor)
                          : doctorId}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">4–5. Date / time</dt>
                      <dd className="font-semibold text-brand-dark">
                        {selectedDate} · {formatSlotLabel(slot)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Fee</dt>
                      <dd className="font-semibold text-brand-dark">
                        {feeLabel}
                      </dd>
                    </div>
                  </dl>

                  {hasFee ? (
                    <div className="space-y-3 rounded-2xl border border-amber-100 bg-amber-50/70 p-4">
                      <p className="text-sm font-semibold text-amber-950">
                        Payment required
                      </p>
                      <p className="text-xs text-amber-900/80">
                        Choose how you will pay the consultation fee.
                      </p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {(
                          [
                            { id: "later", label: "Pay later" },
                            { id: "zaad", label: "Zaad" },
                            { id: "edahab", label: "eDahab" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPayMethod(opt.id)}
                            className={cn(
                              "rounded-xl border px-3 py-2 text-sm font-semibold",
                              payMethod === opt.id
                                ? "border-primary bg-white text-primary ring-2 ring-primary/20"
                                : "border-amber-100 bg-white/70 text-brand-dark"
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {payMethod !== "later" ? (
                        <Input
                          value={payPhone}
                          onChange={(e) => setPayPhone(e.target.value)}
                          placeholder="Mobile money phone (optional)"
                        />
                      ) : (
                        <p className="text-xs text-amber-900/70">
                          After requesting, you can View · Print · Pay now, or
                          the hospital can collect payment when they confirm.
                        </p>
                      )}
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-brand-muted">
                      Reason (optional)
                    </label>
                    <Input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Why are you visiting?"
                    />
                  </div>

                  <label className="flex items-start gap-3 rounded-xl border border-blue-100 p-3 text-sm">
                    <Checkbox
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I consent to share my booking and contact details with the
                      hospital so they can process this appointment request.
                    </span>
                  </label>

                  {!signedIn ? (
                    <p className="text-xs text-amber-700">
                      You will be asked to sign in before submitting.
                    </p>
                  ) : null}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canProceed() || booking}
                  >
                    {booking
                      ? "Submitting…"
                      : hasFee
                        ? payMethod === "later"
                          ? `Request · pay later ${feeLabel}`
                          : `Request · ${payMethod.toUpperCase()} ${feeLabel}`
                        : "Request appointment"}
                  </Button>
                </form>
              ) : null}

              {step === "success" && created ? (
                <div className="space-y-4 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h2 className="font-heading text-xl font-bold text-brand-dark">
                    Appointment requested
                  </h2>
                  <dl className="space-y-2 rounded-2xl bg-brand-light/60 p-4 text-left text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Appointment ID</dt>
                      <dd className="font-mono text-xs font-semibold text-brand-dark">
                        {created.appointmentCode || created.id}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Hospital</dt>
                      <dd className="font-semibold text-brand-dark">
                        {created.facilityName ||
                          (selectedHospital
                            ? hospitalNameOf(selectedHospital)
                            : "—")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Doctor</dt>
                      <dd className="font-semibold text-brand-dark">
                        {created.doctorName ||
                          (selectedDoctor
                            ? doctorNameOf(selectedDoctor)
                            : "—")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Date / time</dt>
                      <dd className="font-semibold text-brand-dark">
                        {new Date(created.scheduledAt).toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Fee</dt>
                      <dd className="font-semibold text-brand-dark">
                        {Number(created.consultationFee ?? fee) > 0
                          ? `${created.currency || currency} ${Number(
                              created.consultationFee ?? fee
                            ).toFixed(2)}`
                          : "Free"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Payment</dt>
                      <dd className="font-semibold text-primary">
                        {paid
                          ? `Paid · ${payMethodLabel}`
                          : Number(created.consultationFee ?? fee) > 0
                            ? "Awaiting payment"
                            : "Not required"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Status</dt>
                      <dd className="font-semibold text-primary">
                        {created.status}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => printBookingReceipt(created)}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      View
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => printBookingReceipt(created)}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print
                    </Button>
                    {!paid && Number(created.consultationFee ?? fee) > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={paying}
                        onClick={() =>
                          setInvoice(
                            bookingInvoice(
                              created,
                              Number(created.consultationFee ?? fee),
                              created.currency || currency
                            )
                          )
                        }
                      >
                        <Wallet className="mr-1.5 h-3.5 w-3.5" />
                        Pay now
                      </Button>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button asChild className="flex-1">
                      <Link to={visitsPath}>
                        <CalendarCheck className="mr-2 h-4 w-4" />
                        My Visits
                      </Link>
                    </Button>
                    <Button asChild variant="outline" className="flex-1">
                      <Link to="/dashboard?section=payments">Payments</Link>
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <PayInvoiceDialog
              open={Boolean(invoice)}
              invoice={invoice}
              busy={paying}
              onClose={() => setInvoice(null)}
              onPay={async ({ method, provider, phone }) => {
                if (!invoice) return
                try {
                  await createPayment({
                    appointmentId: invoice.appointmentId,
                    amount: invoice.amount,
                    currency: invoice.currency,
                    method,
                    status: "PAID",
                    provider,
                    transactionId: phone,
                  }).unwrap()
                  setPaid(true)
                  setInvoice(null)
                  toast.success(
                    `Paid with ${localPayLabel(provider, method)} · ${invoice.currency} ${invoice.amount.toFixed(2)}`
                  )
                } catch {
                  toast.error("Payment failed — try again from Payments")
                }
              }}
            />

            {step !== "confirm" && step !== "success" ? (
              <div className="mt-6 flex gap-2">
                {STEPS.indexOf(step as Exclude<Step, "success">) > 0 ? (
                  <Button type="button" variant="outline" onClick={goBack}>
                    Back
                  </Button>
                ) : null}
                <Button
                  type="button"
                  className="flex-1"
                  disabled={!canProceed()}
                  onClick={goNext}
                >
                  Continue
                </Button>
              </div>
            ) : null}

            {step === "confirm" ? (
              <div className="mt-3">
                <Button type="button" variant="ghost" onClick={goBack}>
                  Back
                </Button>
              </div>
            ) : null}
          </div>
  )

  if (embedded) return body

  return (
    <div className="min-h-[70vh] bg-brand-bg">
      <div className="container-page py-10 sm:py-12">{body}</div>
    </div>
  )
}
