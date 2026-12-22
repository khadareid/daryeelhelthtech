import { createApi } from "@reduxjs/toolkit/query/react"
import { apiBaseQuery } from "@/lib/apiBaseQuery"
import { env } from "@/config/env"
import { unwrapList, unwrapResult } from "@/Redex/lib/ownedApi"
import type { ApiResponse } from "@/Redex/types/Types"

/** SaaS hospital / tenant surfaced via Healthtech proxy */
export type HealthcareHospital = {
  tenantId?: string
  hospitalId?: string
  id?: string
  companyName?: string
  name?: string
  username?: string
  phone?: string | null
  email?: string | null
  city?: string | null
  country?: string | null
  address?: string | null
  logoUrl?: string | null
  publicLogoUrl?: string | null
  description?: string | null
  publicDescription?: string | null
  industry?: string | null
  averageRating?: number | null
  rating?: number | null
  totalReviews?: number | null
  doctors?: HealthcareDoctor[]
  facilities?: HealthcareFacility[]
  _count?: {
    professionalProfiles?: number
    doctors?: number
  }
  doctorsCount?: number
  [key: string]: unknown
}

export type HealthcareFacility = {
  facilityId?: string
  name?: string
  phone?: string | null
  address?: string | null
  city?: string | null
  isMain?: boolean
}

export type HealthcareDepartment = {
  departmentId?: string
  id?: string
  name?: string
  type?: string
  hospitalId?: string
  city?: string | null
  isMain?: boolean
  [key: string]: unknown
}

export type HealthcareDoctor = {
  doctorId?: string
  professionalProfileId?: string
  id?: string
  userId?: string
  name?: string
  specialization?: string | null
  specialty?: string | null
  yearsOfExperience?: number | null
  languages?: string[] | null
  publicBio?: string | null
  publicPhotoUrl?: string | null
  consultationFee?: number | string | null
  currency?: string | null
  averageRating?: number | null
  totalReviews?: number | null
  facilityId?: string | null
  facilityName?: string | null
  hospitalId?: string | null
  hospitalName?: string | null
  city?: string | null
  department?: { name?: string } | string | null
  user?: {
    name?: string
    picture?: string | null
    userId?: string
  } | null
  tenant?: {
    tenantId?: string
    companyName?: string
    city?: string | null
    logoUrl?: string | null
  } | null
  isVerified?: boolean
  [key: string]: unknown
}

export type HealthcareAvailabilitySlot = {
  start?: string
  end?: string
  time?: string
  label?: string
  scheduledAt?: string
  available?: boolean
  [key: string]: unknown
}

export type HealthcareAvailability = {
  available?: boolean
  slotAvailable?: boolean
  date?: string
  status?: string
  reason?: string | null
  nextAvailable?: string | null
  workingHours?: Array<{ start: string; end: string; breakStart?: string | null; breakEnd?: string | null }>
  slots?: Array<string | HealthcareAvailabilitySlot>
  windows?: unknown[]
  usingDefault?: boolean
  timezone?: string
  [key: string]: unknown
}

export function availabilityStatusLabel(status?: string | null): string {
  const s = String(status || "").toUpperCase()
  if (s === "AVAILABLE") return "Available Today"
  if (s === "BUSY") return "Busy"
  if (s === "ON_LEAVE") return "On Leave"
  if (s === "OFF_DUTY") return "Not Available Today"
  if (s === "HOLIDAY") return "Holiday"
  if (s === "TEMPORARILY_UNAVAILABLE") return "Temporarily Unavailable"
  if (s === "NOT_SCHEDULED") return "Not Scheduled Today"
  if (s === "UNAVAILABLE") return "Unavailable"
  return status ? String(status).replace(/_/g, " ") : "Availability unknown"
}

export function availabilityStatusTone(
  status?: string | null
): "success" | "warning" | "danger" | "secondary" {
  const s = String(status || "").toUpperCase()
  if (s === "AVAILABLE") return "success"
  if (s === "BUSY" || s === "ON_LEAVE" || s === "TEMPORARILY_UNAVAILABLE")
    return "warning"
  if (
    s === "OFF_DUTY" ||
    s === "HOLIDAY" ||
    s === "NOT_SCHEDULED" ||
    s === "UNAVAILABLE"
  )
    return "danger"
  return "secondary"
}

export function formatNextAvailable(iso?: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

export type HealthcareAppointment = {
  id: string
  appointmentCode?: string
  userId?: string
  doctorId?: string | null
  scheduledAt: string
  duration?: number
  reason?: string | null
  notes?: string | null
  status: string
  source?: string
  department?: string | null
  specialty?: string | null
  doctorName?: string | null
  facilityName?: string | null
  externalHospitalId?: string | null
  externalDoctorId?: string | null
  externalTicketId?: string | null
  externalTicketNumber?: string | null
  externalAppointmentId?: string | null
  proposedScheduledAt?: string | null
  proposedMessage?: string | null
  rejectionReason?: string | null
  cancellationReason?: string | null
  cancelledAt?: string | null
  confirmedAt?: string | null
  consultationFee?: number | string | null
  currency?: string | null
  paymentRequired?: boolean | null
  paymentStatus?: string | null
  hospitalPaymentStatus?: string | null
  createdAt?: string
  updatedAt?: string
  [key: string]: unknown
}

export type HealthcareOpdTicket = {
  ticketId?: string | null
  ticketNumber?: string | null
  appointmentId?: string
  externalAppointmentId?: string | null
  hospital?: string | null
  doctor?: string | null
  department?: string | null
  scheduledAt?: string
  status?: string
}

export type CreateHealthcareAppointmentBody = {
  hospitalId: string
  tenantId?: string
  doctorId: string
  facilityId?: string | null
  departmentId?: string | null
  department?: string | null
  scheduledAt: string
  duration?: number
  reason?: string | null
  notes?: string | null
  type?: string | null
  consentId?: string | null
  consentGranted?: boolean
  consultationFee?: number | null
  currency?: string | null
  doctorName?: string | null
  facilityName?: string | null
  specialty?: string | null
  idempotencyKey?: string | null
  externalRequestId?: string | null
}

export type CancelHealthcareAppointmentBody = {
  id: string
  reason?: string
}

export type RequestRescheduleBody = {
  id: string
  proposedScheduledAt: string
  message?: string
}

export type RespondRescheduleBody = {
  id: string
  accept: boolean
}

export function hospitalIdOf(h: HealthcareHospital | null | undefined): string {
  return String(h?.tenantId || h?.hospitalId || h?.id || "")
}

export function hospitalNameOf(h: HealthcareHospital | null | undefined): string {
  return String(h?.companyName || h?.name || "Hospital")
}

export function hospitalLogoOf(h: HealthcareHospital | null | undefined): string | null {
  return (h?.publicLogoUrl || h?.logoUrl || null) as string | null
}

export function hospitalDoctorsCount(h: HealthcareHospital | null | undefined): number {
  if (typeof h?.doctorsCount === "number") return h.doctorsCount
  if (typeof h?._count?.professionalProfiles === "number") {
    return h._count.professionalProfiles
  }
  if (typeof h?._count?.doctors === "number") return h._count.doctors
  if (Array.isArray(h?.doctors)) return h.doctors.length
  return 0
}

export function hospitalRatingOf(h: HealthcareHospital | null | undefined): number | null {
  const r = h?.rating ?? h?.averageRating
  return typeof r === "number" ? r : r != null ? Number(r) : null
}

export function doctorIdOf(d: HealthcareDoctor | null | undefined): string {
  return String(d?.doctorId || d?.user?.userId || d?.userId || d?.id || "")
}

export function doctorNameOf(d: HealthcareDoctor | null | undefined): string {
  const raw = String(d?.user?.name || d?.name || "Doctor").trim()
  if (!raw) return "Doctor"
  if (/^dr\.?\s/i.test(raw)) return raw.replace(/^dr\.?\s+/i, "Dr. ")
  return `Dr. ${raw}`
}

export function doctorPhotoOf(d: HealthcareDoctor | null | undefined): string | null {
  const url = String(d?.publicPhotoUrl || d?.user?.picture || "").trim()
  return url || null
}

/** First letters of hospital-doctor name (e.g. Dr. Amina Hassan → AH). */
export function doctorInitialsOf(d: HealthcareDoctor | null | undefined): string {
  const raw = doctorNameOf(d).replace(/^dr\.?\s+/i, "").trim()
  const parts = raw.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  }
  return (parts[0]?.slice(0, 2) || "DR").toUpperCase()
}

export function doctorSpecialtyOf(d: HealthcareDoctor | null | undefined): string {
  const profile = (d as any)?.professionalProfile
  if (typeof d?.department === "string" && d.department) return d.department
  if (d?.department && typeof d.department === "object" && d.department.name) {
    return String(d.specialization || d.specialty || d.department.name)
  }
  return String(
    d?.specialization ||
      d?.specialty ||
      profile?.specialization ||
      "General"
  )
}

/** Reads ProfessionalProfile.consultationFee (Decimal may arrive as string). */
export function doctorFeeOf(d: HealthcareDoctor | null | undefined): number {
  const profile = (d as any)?.professionalProfile
  const raw =
    d?.consultationFee ??
    profile?.consultationFee ??
    null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function doctorCurrencyOf(
  d: HealthcareDoctor | null | undefined
): string {
  const profile = (d as any)?.professionalProfile
  return String(d?.currency || profile?.currency || "USD")
}

export function doctorHospitalNameOf(d: HealthcareDoctor | null | undefined): string {
  return String(d?.hospitalName || d?.tenant?.companyName || d?.facilityName || "")
}

export function departmentIdOf(dep: HealthcareDepartment): string {
  return String(dep.departmentId || dep.id || dep.name || "")
}

export function normalizeAvailabilitySlots(
  avail: HealthcareAvailability | HealthcareAvailabilitySlot[] | string[] | null | undefined
): string[] {
  if (!avail) return []
  const raw = Array.isArray(avail)
    ? avail
    : Array.isArray(avail.slots)
      ? avail.slots
      : []
  const labels: string[] = []
  for (const slot of raw) {
    if (typeof slot === "string") {
      labels.push(slot)
      continue
    }
    const start =
      slot?.start || slot?.scheduledAt || slot?.time || slot?.label || ""
    if (!start) continue
    if (slot.available === false) continue
    labels.push(String(start))
  }
  return labels
}

const BASE = "/healthcare"

type HospitalQueryArgs = {
  search?: string
  city?: string
  department?: string
  availableToday?: string | boolean
  availableThisWeek?: string | boolean
  page?: number
  limit?: number
}

function hospitalQueryParams(params?: HospitalQueryArgs | void) {
  if (!params) return undefined
  return {
    ...params,
    availableToday:
      params.availableToday === true
        ? "true"
        : params.availableToday === false
          ? undefined
          : params.availableToday,
    availableThisWeek:
      params.availableThisWeek === true
        ? "true"
        : params.availableThisWeek === false
          ? undefined
          : params.availableThisWeek,
  }
}

/** Public SaaS directory fallback when Healthtech proxy returns SAAS_UNAVAILABLE. */
async function fetchPublicHospitals(
  params?: HospitalQueryArgs | void
): Promise<HealthcareHospital[]> {
  const url = new URL(`${env.saasPublicApiUrl}/company/public-hospitals`)
  const q = hospitalQueryParams(params)
  if (q) {
    for (const [key, value] of Object.entries(q)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value))
      }
    }
  }
  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  })
  if (!res.ok) {
    throw new Error(`Public hospitals failed (${res.status})`)
  }
  const json = (await res.json()) as ApiResponse<HealthcareHospital[]>
  return unwrapList(json)
}

async function fetchPublicHospital(
  hospitalId: string
): Promise<HealthcareHospital> {
  const res = await fetch(
    `${env.saasPublicApiUrl}/company/public-hospitals/${encodeURIComponent(hospitalId)}`,
    { headers: { Accept: "application/json" } }
  )
  if (!res.ok) {
    throw new Error(`Public hospital failed (${res.status})`)
  }
  const json = (await res.json()) as ApiResponse<HealthcareHospital>
  return unwrapResult(json)
}

export const healthcareApi = createApi({
  reducerPath: "healthcareApi",
  baseQuery: apiBaseQuery,
  tagTypes: [
    "HealthcareHospitals",
    "HealthcareDoctors",
    "HealthcareAppointments",
    "HealthcareOpd",
    "HealthcareHospitalRequests",
    "HealthcareMyDoctor",
    "HealthcareIdentityCodes",
  ],
  endpoints: (builder) => ({
    getHospitals: builder.query<
      HealthcareHospital[],
      HospitalQueryArgs | void
    >({
      async queryFn(params, _api, _extra, baseQuery) {
        const result = await baseQuery({
          url: `${BASE}/hospitals`,
          method: "GET",
          params: hospitalQueryParams(params),
        })
        if (!result.error) {
          return {
            data: unwrapList(
              result.data as ApiResponse<HealthcareHospital[]>
            ),
          }
        }
        try {
          const data = await fetchPublicHospitals(params)
          return { data }
        } catch {
          return { error: result.error }
        }
      },
      providesTags: ["HealthcareHospitals"],
    }),

    getHospital: builder.query<HealthcareHospital, string>({
      async queryFn(hospitalId, _api, _extra, baseQuery) {
        const result = await baseQuery({
          url: `${BASE}/hospitals/${hospitalId}`,
          method: "GET",
        })
        if (!result.error) {
          return {
            data: unwrapResult(
              result.data as ApiResponse<HealthcareHospital>
            ),
          }
        }
        try {
          const data = await fetchPublicHospital(hospitalId)
          return { data }
        } catch {
          return { error: result.error }
        }
      },
      providesTags: (_r, _e, id) => [{ type: "HealthcareHospitals", id }],
    }),

    getDepartments: builder.query<HealthcareDepartment[], string>({
      async queryFn(hospitalId, _api, _extra, baseQuery) {
        const result = await baseQuery({
          url: `${BASE}/hospitals/${hospitalId}/departments`,
          method: "GET",
        })
        if (!result.error) {
          return {
            data: unwrapList(
              result.data as ApiResponse<HealthcareDepartment[]>
            ),
          }
        }
        try {
          const hospital = await fetchPublicHospital(hospitalId)
          const facilities = Array.isArray(hospital.facilities)
            ? hospital.facilities
            : []
          const departments: HealthcareDepartment[] = facilities.map((f) => ({
            departmentId: f.facilityId,
            name: f.name,
            type: "FACILITY",
            hospitalId,
            city: f.city || null,
            isMain: Boolean(f.isMain),
          }))
          return { data: departments }
        } catch {
          return { error: result.error }
        }
      },
      providesTags: (_r, _e, id) => [{ type: "HealthcareHospitals", id }],
    }),

    getDoctors: builder.query<
      HealthcareDoctor[],
      {
        search?: string
        specialization?: string
        specialty?: string
        department?: string
        city?: string
        hospitalId?: string
        page?: number
        limit?: number
      } | void
    >({
      query: (params) => ({
        url: `${BASE}/doctors`,
        method: "GET",
        params: params ?? undefined,
      }),
      transformResponse: (res: ApiResponse<HealthcareDoctor[]>) =>
        unwrapList(res),
      providesTags: ["HealthcareDoctors"],
    }),

    getHospitalDoctors: builder.query<
      HealthcareDoctor[],
      {
        hospitalId: string
        search?: string
        specialization?: string
        specialty?: string
        department?: string
        page?: number
        limit?: number
      }
    >({
      async queryFn({ hospitalId, ...params }, _api, _extra, baseQuery) {
        const result = await baseQuery({
          url: `${BASE}/hospitals/${hospitalId}/doctors`,
          method: "GET",
          params,
        })
        if (!result.error) {
          return {
            data: unwrapList(result.data as ApiResponse<HealthcareDoctor[]>),
          }
        }
        try {
          const hospital = await fetchPublicHospital(hospitalId)
          let doctors = Array.isArray(hospital.doctors) ? hospital.doctors : []
          const q = String(params.search || "").trim().toLowerCase()
          const specialty = String(
            params.specialization || params.specialty || params.department || ""
          )
            .trim()
            .toLowerCase()
          if (q) {
            doctors = doctors.filter((d) =>
              `${doctorNameOf(d)} ${doctorSpecialtyOf(d)}`
                .toLowerCase()
                .includes(q)
            )
          }
          if (specialty) {
            doctors = doctors.filter((d) =>
              doctorSpecialtyOf(d).toLowerCase().includes(specialty)
            )
          }
          return { data: doctors }
        } catch {
          return { error: result.error }
        }
      },
      providesTags: (_r, _e, arg) => [
        { type: "HealthcareDoctors", id: arg.hospitalId },
      ],
    }),

    getDoctor: builder.query<HealthcareDoctor, string>({
      query: (doctorId) => ({
        url: `${BASE}/doctors/${doctorId}`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<HealthcareDoctor>) =>
        unwrapResult(res),
      providesTags: (_r, _e, id) => [{ type: "HealthcareDoctors", id }],
    }),

    getDoctorAvailability: builder.query<
      HealthcareAvailability,
      { doctorId: string; date?: string }
    >({
      query: ({ doctorId, date }) => ({
        url: `${BASE}/doctors/${doctorId}/availability`,
        method: "GET",
        params: date ? { date } : undefined,
      }),
      transformResponse: (res: ApiResponse<HealthcareAvailability>) =>
        unwrapResult(res),
    }),

    getAppointments: builder.query<
      HealthcareAppointment[],
      { status?: string } | void
    >({
      query: (params) => ({
        url: `${BASE}/appointments`,
        method: "GET",
        params: params ?? undefined,
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment[]>) =>
        unwrapList(res),
      providesTags: ["HealthcareAppointments"],
    }),

    getAppointment: builder.query<HealthcareAppointment, string>({
      query: (id) => ({
        url: `${BASE}/appointments/${id}`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment>) =>
        unwrapResult(res),
      providesTags: (_r, _e, id) => [{ type: "HealthcareAppointments", id }],
    }),

    createAppointment: builder.mutation<
      HealthcareAppointment,
      CreateHealthcareAppointmentBody
    >({
      query: (body) => ({
        url: `${BASE}/appointments`,
        method: "POST",
        body,
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment>) =>
        unwrapResult(res),
      invalidatesTags: ["HealthcareAppointments", "HealthcareOpd"],
    }),

    cancelAppointment: builder.mutation<
      HealthcareAppointment,
      CancelHealthcareAppointmentBody
    >({
      query: ({ id, reason }) => ({
        url: `${BASE}/appointments/${id}/cancel`,
        method: "POST",
        body: reason ? { reason } : {},
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment>) =>
        unwrapResult(res),
      invalidatesTags: ["HealthcareAppointments", "HealthcareOpd"],
    }),

    requestReschedule: builder.mutation<
      HealthcareAppointment,
      RequestRescheduleBody
    >({
      query: ({ id, proposedScheduledAt, message }) => ({
        url: `${BASE}/appointments/${id}/reschedule`,
        method: "POST",
        body: { proposedScheduledAt, message },
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment>) =>
        unwrapResult(res),
      invalidatesTags: ["HealthcareAppointments"],
    }),

    respondReschedule: builder.mutation<
      HealthcareAppointment,
      RespondRescheduleBody
    >({
      query: ({ id, accept }) => ({
        url: `${BASE}/appointments/${id}/reschedule/respond`,
        method: "POST",
        body: { accept },
      }),
      transformResponse: (res: ApiResponse<HealthcareAppointment>) =>
        unwrapResult(res),
      invalidatesTags: ["HealthcareAppointments"],
    }),

    getOpdTickets: builder.query<HealthcareOpdTicket[], void>({
      query: () => ({
        url: `${BASE}/opd-tickets`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<HealthcareOpdTicket[]>) =>
        unwrapList(res),
      providesTags: ["HealthcareOpd"],
    }),

    getHospitalRequests: builder.query<
      Array<{
        id: string
        healthId?: string
        hospitalName?: string | null
        branchName?: string | null
        doctorName?: string | null
        department?: string | null
        message?: string | null
        status?: string
        createdAt?: string
        respondedAt?: string | null
      }>,
      void
    >({
      query: () => ({
        url: `${BASE}/hospital-requests`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<any[]>) => unwrapList(res),
      providesTags: ["HealthcareHospitalRequests"],
    }),

    respondHospitalRequest: builder.mutation<
      unknown,
      { id: string; accept: boolean }
    >({
      query: ({ id, accept }) => ({
        url: `${BASE}/hospital-requests/${id}/respond`,
        method: "POST",
        body: { accept },
      }),
      transformResponse: (res: ApiResponse<unknown>) => unwrapResult(res),
      invalidatesTags: ["HealthcareHospitalRequests"],
    }),

    getIdentityCodes: builder.query<
      Array<{
        verificationId: string
        healthId?: string
        purpose?: string
        code: string
        expiresAt: string
        createdAt?: string
        notificationId?: string | null
      }>,
      void
    >({
      query: () => ({
        url: `${BASE}/identity-codes`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<any[]>) => unwrapList(res),
      providesTags: ["HealthcareIdentityCodes"],
    }),

    getMyDoctorAssignments: builder.query<
      Array<{
        id: string
        healthId?: string
        doctorName?: string | null
        hospitalName?: string | null
        department?: string | null
        specialty?: string | null
        status?: string
        assignedAt?: string
        reassignmentReason?: string | null
      }>,
      void
    >({
      query: () => ({
        url: `${BASE}/my-doctor`,
        method: "GET",
      }),
      transformResponse: (res: ApiResponse<any[]>) => unwrapList(res),
      providesTags: ["HealthcareMyDoctor"],
    }),

    requestDoctorChange: builder.mutation<
      unknown,
      { assignmentId: string; reason?: string }
    >({
      query: ({ assignmentId, reason }) => ({
        url: `${BASE}/my-doctor/${assignmentId}/change-request`,
        method: "POST",
        body: { reason },
      }),
      transformResponse: (res: ApiResponse<unknown>) => unwrapResult(res),
      invalidatesTags: ["HealthcareMyDoctor"],
    }),
  }),
})

export const {
  useGetHospitalsQuery,
  useGetHospitalQuery,
  useGetDepartmentsQuery,
  useGetDoctorsQuery,
  useGetHospitalDoctorsQuery,
  useGetDoctorQuery,
  useGetDoctorAvailabilityQuery,
  useGetAppointmentsQuery,
  useGetAppointmentQuery,
  useCreateAppointmentMutation,
  useCancelAppointmentMutation,
  useRequestRescheduleMutation,
  useRespondRescheduleMutation,
  useGetOpdTicketsQuery,
  useGetHospitalRequestsQuery,
  useRespondHospitalRequestMutation,
  useGetIdentityCodesQuery,
  useGetMyDoctorAssignmentsQuery,
  useRequestDoctorChangeMutation,
} = healthcareApi
