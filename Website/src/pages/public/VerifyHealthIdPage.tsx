import { Link, useParams } from "react-router-dom"
import { AlertTriangle, ShieldCheck } from "lucide-react"
import { useVerifyHealthIdCardQuery } from "@/Redex/service/health/HealthApi"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { siteConfig } from "@/config/site"

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-blue-50 py-3 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-right text-sm font-semibold text-[#0B3D91]">
        {value?.trim() || "Not provided"}
      </span>
    </div>
  )
}

export default function VerifyHealthIdPage() {
  const { token = "" } = useParams<{ token: string }>()
  const { data, isLoading, isError, error, refetch } = useVerifyHealthIdCardQuery(
    token,
    { skip: !token }
  )

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:py-14">
      <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-[0_16px_40px_rgba(11,61,145,0.12)]">
        <div className="bg-gradient-to-r from-[#0B3D91] to-[#146AFB] px-5 py-5 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-100">
            {siteConfig.appName}
          </p>
          <h1 className="mt-1 font-heading text-xl font-bold">
            Health ID verification
          </h1>
          <p className="mt-1 text-sm text-blue-50/95">
            Secure token check — no email, phone, or Health ID in the QR code.
          </p>
        </div>

        <div className="p-5">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : null}

          {isError || !token ? (
            <div className="py-6 text-center">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="mt-3 font-heading text-lg font-bold text-[#0B3D91]">
                Could not verify this card
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {(error as { data?: { message?: string } })?.data?.message ||
                  "Invalid or inactive verification token."}
              </p>
              <Button
                className="mt-4 h-9 rounded-xl"
                variant="outline"
                onClick={() => void refetch()}
              >
                Try again
              </Button>
            </div>
          ) : null}

          {data?.verified ? (
            <div>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Badge className="bg-emerald-50 text-emerald-800 hover:bg-emerald-50">
                  <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                  Verified
                </Badge>
                <Badge variant="secondary">{data.memberStatus}</Badge>
              </div>
              <p className="font-heading text-2xl font-bold text-[#0B3D91]">
                {data.displayName}
              </p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Token · {data.cardToken}
              </p>

              <div className="mt-4 rounded-xl border border-blue-50 bg-[#F5F9FF]/60 px-3">
                <Row label="Blood type" value={data.bloodType} />
                <Row label="Allergies" value={data.allergiesSummary} />
                <Row label="Conditions" value={data.conditionsSummary} />
                <Row
                  label="Emergency contact"
                  value={
                    data.emergencyContactName
                      ? `${data.emergencyContactName}${
                          data.emergencyContactPhone
                            ? ` · ${data.emergencyContactPhone}`
                            : ""
                        }`
                      : null
                  }
                />
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                Verified {data.verifiedAt
                  ? new Date(data.verifiedAt).toLocaleString()
                  : "just now"}
                . This page shows emergency-awareness details only. It is not a
                full medical record.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link to="/" className="font-semibold text-primary hover:underline">
          Back to {siteConfig.appName}
        </Link>
      </p>
    </div>
  )
}
