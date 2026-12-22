import { FormEvent, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { enumLabel, DOCUMENT_TYPE_OPTIONS } from "@/lib/enums"
import { EnumSelect } from "@/components/ui/enum-select"
import {
  useCreateMedicalDocumentMutation,
  useListLabResultsQuery,
  useListMedicalDocumentsQuery,
  useListMedicalRecordsQuery,
  useListPrescriptionsQuery,
} from "@/Redex/service/health/HealthApi"
import { ConditionsSection } from "@/components/healthcare/ConditionsSection"

type Tab = "visits" | "labs" | "documents" | "prescriptions" | "conditions"

function SourceBadge({ verified }: { verified?: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        verified
          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
          : "bg-sky-50 text-primary ring-1 ring-primary/20"
      }`}
    >
      {verified ? "Hospital Record" : "Patient Submitted"}
    </span>
  )
}

export function HealthRecordsSection() {
  const [tab, setTab] = useState<Tab>("visits")
  const { data: records = [], isLoading: loadingRecords } =
    useListMedicalRecordsQuery()
  const { data: labs = [], isLoading: loadingLabs } = useListLabResultsQuery()
  const {
    data: docs = [],
    isLoading: loadingDocs,
    refetch: refetchDocs,
  } = useListMedicalDocumentsQuery()
  const { data: prescriptions = [], isLoading: loadingRx } =
    useListPrescriptionsQuery()
  const [createDoc] = useCreateMedicalDocumentMutation()
  const [docForm, setDocForm] = useState({
    title: "",
    documentType: "REPORT",
    fileUrl: "",
    description: "",
  })

  const onUpload = async (e: FormEvent) => {
    e.preventDefault()
    if (!docForm.title.trim() || !docForm.fileUrl.trim()) {
      toast.error("Title and file URL are required")
      return
    }
    try {
      await createDoc({
        title: docForm.title.trim(),
        documentType: docForm.documentType,
        fileUrl: docForm.fileUrl.trim(),
        description: docForm.description || "Patient submitted file",
        documentDate: new Date().toISOString(),
      }).unwrap()
      setDocForm({
        title: "",
        documentType: "REPORT",
        fileUrl: "",
        description: "",
      })
      refetchDocs()
      toast.success("Uploaded as Patient Submitted")
    } catch {
      toast.error("Could not upload document")
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-xl font-bold text-brand-dark">
          Health Records
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review visits, labs, prescriptions, and documents. Official clinical
          records are created by your care team.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["visits", "Visits"],
            ["labs", "Lab Results"],
            ["documents", "Documents"],
            ["prescriptions", "Prescriptions"],
            ["conditions", "Medical Conditions"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              tab === id
                ? "bg-primary text-white"
                : "border border-blue-100 bg-brand-light text-primary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "conditions" ? <ConditionsSection /> : null}

      {tab === "visits" ? (
        <div className="space-y-3">
          {loadingRecords ? <Skeleton className="h-28 rounded-2xl" /> : null}
          {records.map((r) => (
            <Card key={r.id} className="border-blue-100">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-brand-dark">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {enumLabel(r.recordType)} ·{" "}
                      {new Date(r.recordDate).toLocaleDateString()}
                    </p>
                  </div>
                  <SourceBadge verified />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {[r.doctorName, r.facilityName].filter(Boolean).join(" · ") ||
                    "Hospital visit"}
                </p>
                {r.diagnosis ? (
                  <p className="mt-1 text-sm">{r.diagnosis}</p>
                ) : null}
              </CardContent>
            </Card>
          ))}
          {!loadingRecords && records.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-blue-200 px-4 py-8 text-center text-sm text-muted-foreground">
              No visit records yet. Your clinician will add these after a visit.
            </p>
          ) : null}
        </div>
      ) : null}

      {tab === "labs" ? (
        <div className="space-y-3">
          {loadingLabs ? <Skeleton className="h-28 rounded-2xl" /> : null}
          {labs.map((l) => (
            <Card key={l.id} className="border-blue-100">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-brand-dark">{l.testName}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.labName || "Lab"} ·{" "}
                      {new Date(l.resultDate).toLocaleDateString()}
                    </p>
                  </div>
                  <SourceBadge verified />
                </div>
                <p className="mt-2 text-sm">
                  {l.resultValue ?? "—"} {l.unit ?? ""}
                  {l.referenceRange ? ` · range ${l.referenceRange}` : ""}
                </p>
              </CardContent>
            </Card>
          ))}
          {!loadingLabs && labs.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-blue-200 px-4 py-8 text-center text-sm text-muted-foreground">
              No lab results yet. Results appear when your clinician or lab
              publishes them.
            </p>
          ) : null}
        </div>
      ) : null}

      {tab === "prescriptions" ? (
        <div className="space-y-3">
          {loadingRx ? <Skeleton className="h-28 rounded-2xl" /> : null}
          {prescriptions.map((p) => (
            <Card key={p.id} className="border-blue-100">
              <CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-brand-dark">
                    {p.prescriptionNumber}
                  </p>
                  <SourceBadge verified />
                </div>
                <p className="text-xs text-muted-foreground">
                  {p.status} ·{" "}
                  {p.issuedAt ? new Date(p.issuedAt).toLocaleDateString() : ""}
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  {(p.items ?? []).map((i) => (
                    <li key={i.id}>
                      {i.medicineName} {i.dosage ? `· ${i.dosage}` : ""}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
          {!loadingRx && prescriptions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-blue-200 px-4 py-8 text-center text-sm text-muted-foreground">
              No prescriptions yet. Only your clinician can issue these.
            </p>
          ) : null}
        </div>
      ) : null}

      {tab === "documents" ? (
        <div className="space-y-4">
          <Card className="border-blue-100">
            <CardContent className="p-4">
              <p className="text-sm font-semibold text-brand-dark">
                Upload a file
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Patient uploads are labeled Patient Submitted — they are not
                official medical records.
              </p>
              <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={onUpload}>
                <Input
                  placeholder="Title *"
                  value={docForm.title}
                  onChange={(e) =>
                    setDocForm({ ...docForm, title: e.target.value })
                  }
                />
                <EnumSelect
                  label="Document type"
                  value={docForm.documentType}
                  onChange={(v) => setDocForm({ ...docForm, documentType: v })}
                  options={DOCUMENT_TYPE_OPTIONS}
                  required
                />
                <Input
                  className="sm:col-span-2"
                  placeholder="File URL *"
                  value={docForm.fileUrl}
                  onChange={(e) =>
                    setDocForm({ ...docForm, fileUrl: e.target.value })
                  }
                />
                <Button type="submit" className="sm:col-span-2">
                  Upload as Patient Submitted
                </Button>
              </form>
            </CardContent>
          </Card>
          {loadingDocs ? <Skeleton className="h-28 rounded-2xl" /> : null}
          {docs.map((d) => (
            <Card key={d.id} className="border-blue-100">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold text-brand-dark">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {enumLabel(d.documentType)} ·{" "}
                    {d.documentDate
                      ? new Date(d.documentDate).toLocaleDateString()
                      : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <SourceBadge verified={Boolean(d.isVerified)} />
                  <a
                    href={d.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-primary underline"
                  >
                    Open
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  )
}
