import {
  CareAssignmentStatus,
  ConsentStatus,
  IdentityVerificationStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { createNotification } from "../notification.service";
import { HttpError } from "../../utils/ownership";
import {
  auditToken,
  codesMatch,
  generateIdentityCode,
  hashIdentityCode,
  identityExpiryMinutes,
} from "../../utils/patientIdentityVerify";
import {
  findPatientByHealthId,
  normalizeHealthId,
} from "./hospitalPatientRequest.service";

const BASIC_SELECT = {
  userid: true,
  healthId: true,
  fullName: true,
  phone: true,
  email: true,
  gender: true,
  dateOfBirth: true,
  country: true,
  region: true,
  city: true,
  isActive: true,
  isSuspended: true,
  role: true,
} as const;

function toSummary(user: {
  userid: string;
  healthId: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  gender: string | null;
  dateOfBirth: Date | null;
  country: string | null;
  region: string | null;
  city: string | null;
  isActive: boolean;
  isSuspended: boolean;
  role: string;
}) {
  const healthId = normalizeHealthId(user.healthId || "");
  return {
    patientId: user.userid,
    healthtechUserId: user.userid,
    healthId,
    name: user.fullName,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    gender: user.gender,
    dateOfBirth: user.dateOfBirth?.toISOString() || null,
    country: user.country,
    region: user.region,
    city: user.city,
    isActive: user.isActive,
    isSuspended: user.isSuspended,
    role: String(user.role),
    status: user.isSuspended
      ? "SUSPENDED"
      : user.isActive
        ? "ACTIVE"
        : "INACTIVE",
  };
}

/** Unified discovery — identity only, never medical records */
export async function searchPatientsUnified(qRaw: string, limit = 20) {
  const q = String(qRaw || "").trim();
  if (q.length < 2) {
    throw new HttpError(400, "Search query must be at least 2 characters");
  }

  const healthId = normalizeHealthId(q);
  const healthIdCompact = healthId.replace(/-/g, "");
  const take = Math.min(50, Math.max(1, limit));

  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    healthId: { not: null },
    OR: [
      { healthId: { equals: healthId, mode: "insensitive" } },
      { healthId: { equals: healthIdCompact, mode: "insensitive" } },
      { healthId: { contains: healthId.replace(/^DYL-?/i, ""), mode: "insensitive" } },
      { fullName: { contains: q, mode: "insensitive" } },
      { phone: { contains: q.replace(/\s+/g, "") } },
      { phone: { contains: q } },
    ],
  };

  const rows = await prisma.user.findMany({
    where,
    select: BASIC_SELECT,
    take,
    orderBy: { fullName: "asc" },
  });

  return {
    items: rows.filter((r) => r.healthId).map(toSummary),
    meta: { total: rows.length, limit: take },
  };
}

export async function getBasicPatientProfile(patientId: string) {
  const user = await prisma.user.findFirst({
    where: { userid: patientId, deletedAt: null },
    select: BASIC_SELECT,
  });
  if (!user?.healthId) throw new HttpError(404, "Patient not found");
  return toSummary(user);
}

export async function listPatientHospitalConnections(patientId: string) {
  const requests = await prisma.hospitalPatientRequest.findMany({
    where: { userId: patientId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const assignments = await prisma.patientCareAssignment.findMany({
    where: {
      userId: patientId,
      status: {
        in: [
          CareAssignmentStatus.ASSIGNED,
          CareAssignmentStatus.ACCEPTED,
          CareAssignmentStatus.REASSIGNED,
          CareAssignmentStatus.PENDING,
        ],
      },
    },
    orderBy: { assignedAt: "desc" },
    take: 20,
  });
  return { requests, assignments };
}

export async function listPatientAssignments(patientId: string) {
  return prisma.patientCareAssignment.findMany({
    where: { userId: patientId },
    orderBy: { assignedAt: "desc" },
    take: 50,
  });
}

export async function requestIdentityVerification(opts: {
  healthId: string;
  tenantId?: string | null;
  actorUserId?: string | null;
  purpose?: string;
}) {
  const outcome = await findPatientByHealthId(opts.healthId);
  if (!outcome.found || !outcome.patient) {
    throw Object.assign(new Error("Daryeel Health ID Not Found"), {
      status: 404,
      code: "HEALTH_ID_NOT_FOUND",
    });
  }

  // Expire prior pending codes for this patient/purpose
  await prisma.patientIdentityVerification.updateMany({
    where: {
      userId: outcome.patient.userid,
      status: IdentityVerificationStatus.PENDING,
      purpose: opts.purpose || "HOSPITAL_CONNECTION",
    },
    data: { status: IdentityVerificationStatus.EXPIRED },
  });

  const plainCode = generateIdentityCode();
  const expiresAt = new Date(Date.now() + identityExpiryMinutes() * 60_000);

  const row = await prisma.patientIdentityVerification.create({
    data: {
      userId: outcome.patient.userid,
      healthId: outcome.patient.healthId,
      codeHash: hashIdentityCode(plainCode),
      expiresAt,
      requestedByTenantId: opts.tenantId || null,
      requestedByUserId: opts.actorUserId || null,
      purpose: opts.purpose || "HOSPITAL_CONNECTION",
    },
  });

  await createNotification({
    userId: outcome.patient.userid,
    title: "Your 4-digit verification code",
    body: [
      `🏥 DARYEEL HEALTH`,
      ``,
      `Your identity verification code is: ${plainCode}`,
      ``,
      `This code expires in ${identityExpiryMinutes()} minutes.`,
      `Share it only with your hospital staff to confirm your Health ID (${outcome.patient.healthId}).`,
      ``,
      `You can also find this code on your Dashboard.`,
      `Do not share this code with anyone else.`,
    ].join("\n"),
    type: "SYSTEM",
    channel: "IN_APP",
    idempotencyKey: `identity_verify_${row.id}`,
    data: {
      kind: "IDENTITY_CODE",
      code: plainCode,
      verificationId: row.id,
      healthId: outcome.patient.healthId,
      purpose: row.purpose,
      codeDigits: 4,
      expiresAt: expiresAt.toISOString(),
      expiresInMinutes: identityExpiryMinutes(),
      brand: "DARYEEL",
      section: "dashboard",
    },
  }).catch(() => undefined);

  return {
    verificationId: row.id,
    healthId: outcome.patient.healthId,
    patientId: outcome.patient.userid,
    status: row.status,
    expiresAt: row.expiresAt.toISOString(),
    auditToken: auditToken(row.id),
    // Code is delivered only to the patient (IN_APP). Never expose to SaaS.
    patient: toSummary({
      ...outcome.result!,
      userid: outcome.patient.userid,
      healthId: outcome.patient.healthId,
      fullName: outcome.patient.fullName,
      phone: outcome.patient.phone,
      email: outcome.patient.email,
      gender: outcome.patient.gender as any,
      dateOfBirth: outcome.result!.dateOfBirth,
      country: outcome.patient.country,
      region: outcome.patient.region,
      city: outcome.patient.city,
      isActive: outcome.patient.isActive,
      isSuspended: outcome.patient.isSuspended,
      role: outcome.patient.role,
    }),
  };
}

/** Patient dashboard — show active 4-digit identity codes (never exposed to SaaS). */
export async function listMyPendingIdentityCodes(userId: string) {
  const now = new Date();

  // Expire stale pending rows opportunistically
  await prisma.patientIdentityVerification
    .updateMany({
      where: {
        userId,
        status: IdentityVerificationStatus.PENDING,
        expiresAt: { lt: now },
      },
      data: { status: IdentityVerificationStatus.EXPIRED },
    })
    .catch(() => undefined);

  const pending = await prisma.patientIdentityVerification.findMany({
    where: {
      userId,
      status: IdentityVerificationStatus.PENDING,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (!pending.length) return [];

  const keys = pending.map((row) => `identity_verify_${row.id}`);
  const notifications = await prisma.notification.findMany({
    where: {
      userId,
      idempotencyKey: { in: keys },
    },
  });

  const byKey = new Map(
    notifications.map((n) => [String(n.idempotencyKey || ""), n])
  );

  return pending
    .map((row) => {
      const note = byKey.get(`identity_verify_${row.id}`);
      const data =
        note?.data && typeof note.data === "object" && !Array.isArray(note.data)
          ? (note.data as Record<string, unknown>)
          : {};
      const codeFromData = String(data.code || "").trim();
      const codeFromBody =
        String(note?.body || "").match(/\b(\d{4})\b/)?.[1] || "";
      const code = /^\d{4}$/.test(codeFromData)
        ? codeFromData
        : /^\d{4}$/.test(codeFromBody)
          ? codeFromBody
          : null;

      if (!code) return null;

      return {
        verificationId: row.id,
        healthId: row.healthId,
        purpose: row.purpose,
        code,
        expiresAt: row.expiresAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        notificationId: note?.id || null,
      };
    })
    .filter(Boolean);
}

export async function verifyIdentityCode(opts: {
  patientId?: string;
  healthId?: string;
  verificationId?: string;
  code: string;
  tenantId?: string | null;
  actorUserId?: string | null;
}) {
  const code = String(opts.code || "").trim();
  if (!/^\d{4}$/.test(code)) {
    throw new HttpError(400, "Verification code must be 4 digits");
  }

  const healthId = opts.healthId
    ? normalizeHealthId(opts.healthId)
    : undefined;

  const row = await prisma.patientIdentityVerification.findFirst({
    where: {
      ...(opts.verificationId ? { id: opts.verificationId } : {}),
      ...(opts.patientId ? { userId: opts.patientId } : {}),
      ...(healthId ? { healthId } : {}),
      status: {
        in: [
          IdentityVerificationStatus.PENDING,
          IdentityVerificationStatus.FAILED,
        ],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!row) {
    throw new HttpError(404, "No pending identity verification found");
  }

  if (row.expiresAt.getTime() < Date.now()) {
    await prisma.patientIdentityVerification.update({
      where: { id: row.id },
      data: { status: IdentityVerificationStatus.EXPIRED },
    });
    throw new HttpError(400, "Verification code expired");
  }

  if (row.attempts >= row.maxAttempts) {
    await prisma.patientIdentityVerification.update({
      where: { id: row.id },
      data: { status: IdentityVerificationStatus.FAILED },
    });
    throw new HttpError(429, "Too many verification attempts");
  }

  if (!codesMatch(row.codeHash, code)) {
    const updated = await prisma.patientIdentityVerification.update({
      where: { id: row.id },
      data: {
        attempts: { increment: 1 },
        status:
          row.attempts + 1 >= row.maxAttempts
            ? IdentityVerificationStatus.FAILED
            : IdentityVerificationStatus.FAILED,
      },
    });
    // Keep PENDING until max attempts for UX — reset FAILED to PENDING if under max
    if (updated.attempts < updated.maxAttempts) {
      await prisma.patientIdentityVerification.update({
        where: { id: row.id },
        data: { status: IdentityVerificationStatus.PENDING },
      });
    }
    throw new HttpError(400, "Invalid verification code");
  }

  const verified = await prisma.patientIdentityVerification.update({
    where: { id: row.id },
    data: {
      status: IdentityVerificationStatus.VERIFIED,
      verifiedAt: new Date(),
      consumedAt: new Date(),
    },
  });

  // Single-use: mark CONSUMED after successful hospital consume path
  await prisma.patientIdentityVerification.update({
    where: { id: row.id },
    data: { status: IdentityVerificationStatus.CONSUMED },
  });

  return {
    verified: true,
    verificationId: verified.id,
    healthId: verified.healthId,
    patientId: verified.userId,
    verifiedAt: verified.verifiedAt?.toISOString() || new Date().toISOString(),
    purpose: verified.purpose,
    auditToken: auditToken(verified.id),
  };
}

export async function getIdentityVerificationStatus(opts: {
  patientId: string;
  verificationId?: string;
}) {
  const row = await prisma.patientIdentityVerification.findFirst({
    where: {
      userId: opts.patientId,
      ...(opts.verificationId ? { id: opts.verificationId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  if (!row) throw new HttpError(404, "Verification not found");
  return {
    verificationId: row.id,
    healthId: row.healthId,
    status: row.status,
    expiresAt: row.expiresAt.toISOString(),
    verifiedAt: row.verifiedAt?.toISOString() || null,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    purpose: row.purpose,
  };
}

export async function upsertCareAssignmentFromSaas(payload: {
  healthId: string;
  patientId?: string;
  tenantId?: string;
  hospitalId?: string;
  hospitalName?: string;
  doctorId?: string;
  doctorName?: string;
  department?: string;
  specialty?: string;
  status?: string;
  assignedByUserId?: string;
  previousDoctorId?: string;
  reason?: string;
}) {
  const healthId = normalizeHealthId(payload.healthId);
  const outcome = await findPatientByHealthId(healthId);
  if (!outcome.found) {
    throw Object.assign(new Error("Daryeel Health ID Not Found"), { status: 404 });
  }

  const userId = payload.patientId || outcome.patient!.userid;
  const status =
    (payload.status as CareAssignmentStatus) || CareAssignmentStatus.ASSIGNED;

  // Close previous active assignment for this tenant when reassigning
  if (payload.tenantId) {
    await prisma.patientCareAssignment.updateMany({
      where: {
        userId,
        externalTenantId: payload.tenantId,
        status: {
          in: [
            CareAssignmentStatus.ASSIGNED,
            CareAssignmentStatus.ACCEPTED,
            CareAssignmentStatus.PENDING,
          ],
        },
      },
      data: {
        status: CareAssignmentStatus.REASSIGNED,
        previousExternalDoctorId: payload.previousDoctorId || undefined,
        reassignmentReason: payload.reason || "Reassigned by hospital",
      },
    });
  }

  const row = await prisma.patientCareAssignment.create({
    data: {
      userId,
      healthId,
      externalTenantId: payload.tenantId || null,
      externalHospitalId: payload.hospitalId || payload.tenantId || null,
      externalDoctorId: payload.doctorId || null,
      doctorName: payload.doctorName || null,
      hospitalName: payload.hospitalName || null,
      department: payload.department || null,
      specialty: payload.specialty || null,
      status,
      assignedByExternalUserId: payload.assignedByUserId || null,
      previousExternalDoctorId: payload.previousDoctorId || null,
      reassignmentReason: payload.reason || null,
    },
  });

  // Consent scope for hospital relationship (does not equal medical record dump)
  await prisma.consent
    .create({
      data: {
        userId,
        hospitalId: payload.hospitalId || payload.tenantId || null,
        hospitalName: payload.hospitalName || null,
        accessLevel: "VIEW",
        status: ConsentStatus.APPROVED,
        grantedAt: new Date(),
        appointments: true,
        purpose: "HOSPITAL_CARE_ASSIGNMENT",
        notes: `Assigned doctor ${payload.doctorName || payload.doctorId || ""}`,
      },
    })
    .catch(() => undefined);

  await createNotification({
    userId,
    title: "Doctor assigned",
    body: `🏥 DARYEEL\n\n${payload.hospitalName || "Your hospital"} assigned ${
      payload.doctorName || "a doctor"
    }${payload.department ? ` (${payload.department})` : ""} to your care.`,
    type: "SYSTEM",
    channel: "IN_APP",
    idempotencyKey: `care_assign_${row.id}`,
    data: {
      assignmentId: row.id,
      doctorId: payload.doctorId,
      hospitalId: payload.hospitalId || payload.tenantId,
    },
  }).catch(() => undefined);

  return row;
}

export async function listMyDoctorAssignments(userId: string) {
  return prisma.patientCareAssignment.findMany({
    where: {
      userId,
      status: {
        in: [
          CareAssignmentStatus.ASSIGNED,
          CareAssignmentStatus.ACCEPTED,
          CareAssignmentStatus.REASSIGNED,
          CareAssignmentStatus.PENDING,
        ],
      },
    },
    orderBy: { assignedAt: "desc" },
    take: 20,
  });
}

/** Patient asks hospital for a new doctor — never auto-reassigns */
export async function requestDoctorChange(opts: {
  userId: string;
  assignmentId: string;
  reason?: string | null;
}) {
  const row = await prisma.patientCareAssignment.findFirst({
    where: { id: opts.assignmentId, userId: opts.userId },
  });
  if (!row) throw new HttpError(404, "Assignment not found");

  const note = opts.reason?.trim()
    ? `Patient requested doctor change: ${opts.reason.trim()}`
    : "Patient requested doctor change";

  const updated = await prisma.patientCareAssignment.update({
    where: { id: row.id },
    data: {
      // Keep assigned doctor; flag request for hospital staff
      reassignmentReason: note,
      status:
        row.status === CareAssignmentStatus.ASSIGNED ||
        row.status === CareAssignmentStatus.ACCEPTED
          ? CareAssignmentStatus.PENDING
          : row.status,
    },
  });

  await createNotification({
    userId: opts.userId,
    title: "Doctor change requested",
    body: `🏥 DARYEEL\n\nYour request to change doctor at ${
      row.hospitalName || "your hospital"
    } was submitted. The hospital must approve before any reassignment.`,
    type: "SYSTEM",
    channel: "IN_APP",
    idempotencyKey: `doctor_change_req_${row.id}_${Date.now()}`,
    data: {
      assignmentId: row.id,
      hospitalId: row.externalHospitalId || row.externalTenantId,
      previousDoctorId: row.externalDoctorId,
    },
  }).catch(() => undefined);

  return updated;
}
