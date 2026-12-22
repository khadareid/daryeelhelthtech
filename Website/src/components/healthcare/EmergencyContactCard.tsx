import { FormEvent, useState } from "react"
import { Link } from "react-router-dom"
import { Phone, Plus, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import {
  useCreateEmergencyContactMutation,
  useListEmergencyContactsQuery,
} from "@/Redex/service/health/HealthApi"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export function EmergencyContactCard({ className }: { className?: string }) {
  const { data: contacts = [], isLoading, refetch } =
    useListEmergencyContactsQuery()
  const [createContact, { isLoading: saving }] =
    useCreateEmergencyContactMutation()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState("")
  const [phone, setPhone] = useState("")
  const [relationship, setRelationship] = useState("FAMILY")

  const primary = contacts.find((c) => c.isPrimary) || contacts[0]

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim() || !phone.trim()) {
      toast.error("Name and phone are required")
      return
    }
    try {
      await createContact({
        fullName: fullName.trim(),
        phone: phone.trim(),
        relationship,
        isPrimary: contacts.length === 0,
      }).unwrap()
      toast.success("Emergency contact saved")
      setFullName("")
      setPhone("")
      setOpen(false)
      void refetch()
    } catch (err: unknown) {
      toast.error(
        (err as { data?: { message?: string } })?.data?.message ||
          "Could not save contact"
      )
    }
  }

  return (
    <article
      className={cn(
        "rounded-2xl border border-rose-100 bg-white p-4 shadow-sm sm:p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-600">
              Daryeel Health
            </p>
            <h2 className="font-heading text-base font-bold text-brand-dark">
              Emergency contact
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Who should we call in an emergency?
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-lg"
          asChild
        >
          <Link to="/dashboard?section=emergency">Open</Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="mt-4 h-16 animate-pulse rounded-xl bg-rose-50/60" />
      ) : primary ? (
        <div className="mt-4 rounded-xl border border-rose-50 bg-rose-50/40 px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-brand-dark">
              {primary.fullName}
            </p>
            <Badge variant="secondary" className="text-[10px]">
              {String(primary.relationship || "Contact").replace(/_/g, " ")}
            </Badge>
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Phone className="h-3.5 w-3.5 text-rose-500" />
            {primary.phone}
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          No emergency contact yet. Add one so hospital staff can reach someone
          quickly.
        </p>
      )}

      {!open ? (
        <Button
          size="sm"
          className="mt-3 h-9 rounded-xl"
          variant={primary ? "outline" : "default"}
          onClick={() => setOpen(true)}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          {primary ? "Add another" : "Add emergency contact"}
        </Button>
      ) : (
        <form onSubmit={onSave} className="mt-4 space-y-3">
          <Input
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-10 rounded-xl"
          />
          <Input
            placeholder="Phone e.g. +252 63…"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-10 rounded-xl"
          />
          <select
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            className="h-10 w-full rounded-xl border border-blue-100 bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="FAMILY">Family</option>
            <option value="SPOUSE">Spouse</option>
            <option value="FRIEND">Friend</option>
            <option value="GUARDIAN">Guardian</option>
            <option value="OTHER">Other</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="sm"
              className="h-9 rounded-xl"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save contact"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 rounded-xl"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </article>
  )
}
