import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Hospital, RefreshCw, Stethoscope, UserRound } from "lucide-react"
import {
  useGetMyDoctorAssignmentsQuery,
  useRequestDoctorChangeMutation,
} from "@/Redex/service/healthcare/HealthcareApi"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function formatWhen(iso?: string | null) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function MyDoctorSection({ className }: { className?: string }) {
  const { data = [], refetch, isFetching } = useGetMyDoctorAssignmentsQuery(
    undefined,
    { pollingInterval: 60_000 }
  )
  const [requestChange, { isLoading }] = useRequestDoctorChangeMutation()
  const [reasonById, setReasonById] = useState<Record<string, string>>({})

  const active = useMemo(
    () =>
      data.filter((row) =>
        ["ASSIGNED", "ACCEPTED", "PENDING"].includes(
          String(row.status || "").toUpperCase()
        )
      ),
    [data]
  )

  async function onRequestChange(assignmentId: string) {
    try {
      await requestChange({
        assignmentId,
        reason: reasonById[assignmentId]?.trim() || undefined,
      }).unwrap()
      toast.success(
        "Change request sent to your hospital. Reassignment needs hospital approval."
      )
      setReasonById((prev) => ({ ...prev, [assignmentId]: "" }))
      void refetch()
    } catch (err: unknown) {
      toast.error(
        (err as { data?: { message?: string } })?.data?.message ||
          "Could not submit change request"
      )
    }
  }

  return (
    <div
      className={cn(
        "rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-5",
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Care team
          </p>
          <h2 className="mt-1 font-heading text-xl font-bold text-brand-dark">
            My Doctor
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Assigned hospital doctors after you accept a connection request.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {active.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
          <Stethoscope className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-brand-dark">
            No assigned doctor yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Accept a hospital request, then the hospital assigns your doctor.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {active.map((row) => (
            <div
              key={row.id}
              className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <UserRound className="h-4 w-4 text-emerald-700" />
                    <p className="text-sm font-semibold text-brand-dark">
                      {row.doctorName || "Assigned doctor"}
                    </p>
                    <Badge variant="secondary">{row.status}</Badge>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <Hospital className="h-3.5 w-3.5" />
                      {row.hospitalName || "Hospital"}
                      {row.department ? ` · ${row.department}` : ""}
                    </p>
                    {row.specialty ? <p>Specialty · {row.specialty}</p> : null}
                    <p>Assigned · {formatWhen(row.assignedAt)}</p>
                    {row.healthId ? (
                      <p className="font-mono">Health ID · {row.healthId}</p>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <input
                  value={reasonById[row.id] || ""}
                  onChange={(e) =>
                    setReasonById((prev) => ({
                      ...prev,
                      [row.id]: e.target.value,
                    }))
                  }
                  placeholder="Reason for change request (optional)"
                  className="h-9 min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isLoading}
                  onClick={() => void onRequestChange(row.id)}
                >
                  Request doctor change
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Does not reassign automatically — hospital staff must approve.
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
