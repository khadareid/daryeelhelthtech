import { FormEvent, useMemo, useState } from "react"
import { toast } from "sonner"
import { HeartPulse } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useCreateChronicConditionMutation,
  useListChronicConditionsQuery,
  useListDiagnosesQuery,
  useListMedicationsQuery,
} from "@/Redex/service/health/HealthApi"

const LIVING_WITH = [
  "Diabetes",
  "Hypertension",
  "Asthma",
  "Heart Disease",
  "Kidney Disease",
  "Other",
]

function RecordBadge({
  kind,
}: {
  kind: "patient" | "doctor" | "hospital"
}) {
  const label =
    kind === "doctor"
      ? "Doctor Verified"
      : kind === "hospital"
        ? "Hospital Record"
        : "Patient Submitted"
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        kind === "patient"
          ? "bg-sky-50 text-primary ring-1 ring-primary/20"
          : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
      }`}
    >
      {label}
    </span>
  )
}

export function ConditionsSection() {
  const { data: conditions = [], isLoading, refetch } =
    useListChronicConditionsQuery()
  const { data: diagnoses = [] } = useListDiagnosesQuery()
  const { data: meds = [] } = useListMedicationsQuery()
  const [create, { isLoading: saving }] = useCreateChronicConditionMutation()
  const [picked, setPicked] = useState("Diabetes")
  const [other, setOther] = useState("")
  const [since, setSince] = useState("")

  const cards = useMemo(() => {
    const fromConditions = conditions.map((c) => ({
      id: c.id,
      name: c.condition,
      status: c.isActive === false ? "Inactive" : c.isControlled ? "Controlled" : "Active",
      since: c.diagnosedAt,
      medication: meds.find((m) =>
        String(m.reason || m.notes || "")
          .toLowerCase()
          .includes(String(c.condition || "").toLowerCase())
      )?.name,
      clinician: c.icdCode ? "Clinician confirmed" : null,
      updated: c.updatedAt,
      source: c.icdCode ? ("doctor" as const) : ("patient" as const),
    }))
    const fromDx = diagnoses.map((d) => ({
      id: d.id,
      name: d.diagnosis,
      status: d.status || (d.isPrimary ? "Primary" : "Confirmed"),
      since: d.diagnosedAt,
      medication: undefined as string | undefined,
      clinician: d.notes || "Official diagnosis",
      updated: d.updatedAt,
      source: "hospital" as const,
    }))
    return [...fromDx, ...fromConditions]
  }, [conditions, diagnoses, meds])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const name = picked === "Other" ? other.trim() : picked
    if (!name) {
      toast.error("Choose a condition")
      return
    }
    try {
      await create({
        condition: name,
        diagnosedAt: since || undefined,
        isActive: true,
        notes: "Patient-reported living-with condition",
      }).unwrap()
      setOther("")
      setSince("")
      refetch()
      toast.success("Saved to My Conditions")
    } catch {
      toast.error("Could not save condition")
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-xl font-bold text-brand-dark">
          My Conditions
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell us what you live with. Official diagnoses are added by your
          doctor — patients cannot create clinical diagnoses.
        </p>
      </div>

      <Card className="border-blue-100 bg-white shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <p className="text-sm font-semibold text-brand-dark">
            I live with / manage
          </p>
          <form className="mt-3 space-y-3" onSubmit={onSubmit}>
            <div className="flex flex-wrap gap-2">
              {LIVING_WITH.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setPicked(name)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                    picked === name
                      ? "bg-primary text-white ring-primary"
                      : "bg-sky-50 text-primary ring-primary/15 hover:bg-white"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            {picked === "Other" ? (
              <Input
                placeholder="Condition name"
                value={other}
                onChange={(e) => setOther(e.target.value)}
              />
            ) : null}
            <label className="block text-sm">
              <span className="text-xs font-medium text-muted-foreground">
                Since (optional)
              </span>
              <Input
                type="date"
                className="mt-1"
                value={since}
                onChange={(e) => setSince(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={saving}>
              Save to My Conditions
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading ? <Skeleton className="h-28 rounded-2xl" /> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <article
            key={c.id}
            className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-[#F5F9FF] p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <HeartPulse className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-heading font-bold text-brand-dark">
                    {c.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">{c.status}</p>
                </div>
              </div>
              <RecordBadge
                kind={
                  c.source === "hospital"
                    ? "hospital"
                    : c.source === "doctor"
                      ? "doctor"
                      : "patient"
                }
              />
            </div>
            <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
              <div className="flex justify-between gap-2">
                <dt>Since / diagnosed</dt>
                <dd className="font-semibold text-brand-dark">
                  {c.since ? new Date(c.since).toLocaleDateString() : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Related medication</dt>
                <dd className="font-semibold text-brand-dark">
                  {c.medication || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Clinician</dt>
                <dd className="max-w-[60%] text-right font-semibold text-brand-dark">
                  {c.clinician || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Last updated</dt>
                <dd className="font-semibold text-brand-dark">
                  {c.updated ? new Date(c.updated).toLocaleDateString() : "—"}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      {!isLoading && cards.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-blue-200 bg-white px-4 py-8 text-center text-sm text-muted-foreground">
          No conditions yet. Add what you live with, or wait for your doctor to
          confirm a diagnosis.
        </p>
      ) : null}
    </div>
  )
}
