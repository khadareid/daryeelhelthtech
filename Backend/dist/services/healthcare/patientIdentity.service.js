"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchPatientsUnified = searchPatientsUnified;
exports.getBasicPatientProfile = getBasicPatientProfile;
exports.listPatientHospitalConnections = listPatientHospitalConnections;
exports.listPatientAssignments = listPatientAssignments;
exports.requestIdentityVerification = requestIdentityVerification;
exports.listMyPendingIdentityCodes = listMyPendingIdentityCodes;
exports.verifyIdentityCode = verifyIdentityCode;
exports.getIdentityVerificationStatus = getIdentityVerificationStatus;
exports.upsertCareAssignmentFromSaas = upsertCareAssignmentFromSaas;
exports.listMyDoctorAssignments = listMyDoctorAssignments;
exports.requestDoctorChange = requestDoctorChange;
const client_1 = require("@prisma/client");
const prisma_1 = require("../../lib/prisma");
const notification_service_1 = require("../notification.service");
const ownership_1 = require("../../utils/ownership");
const patientIdentityVerify_1 = require("../../utils/patientIdentityVerify");
const hospitalPatientRequest_service_1 = require("./hospitalPatientRequest.service");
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
};
function toSummary(user) {
    var _a;
    const healthId = (0, hospitalPatientRequest_service_1.normalizeHealthId)(user.healthId || "");
    return {
        patientId: user.userid,
        healthtechUserId: user.userid,
        healthId,
        name: user.fullName,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        gender: user.gender,
        dateOfBirth: ((_a = user.dateOfBirth) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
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
function searchPatientsUnified(qRaw_1) {
    return __awaiter(this, arguments, void 0, function* (qRaw, limit = 20) {
        const q = String(qRaw || "").trim();
        if (q.length < 2) {
            throw new ownership_1.HttpError(400, "Search query must be at least 2 characters");
        }
        const healthId = (0, hospitalPatientRequest_service_1.normalizeHealthId)(q);
        const healthIdCompact = healthId.replace(/-/g, "");
        const take = Math.min(50, Math.max(1, limit));
        const where = {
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
        const rows = yield prisma_1.prisma.user.findMany({
            where,
            select: BASIC_SELECT,
            take,
            orderBy: { fullName: "asc" },
        });
        return {
            items: rows.filter((r) => r.healthId).map(toSummary),
            meta: { total: rows.length, limit: take },
        };
    });
}
function getBasicPatientProfile(patientId) {
    return __awaiter(this, void 0, void 0, function* () {
        const user = yield prisma_1.prisma.user.findFirst({
            where: { userid: patientId, deletedAt: null },
            select: BASIC_SELECT,
        });
        if (!(user === null || user === void 0 ? void 0 : user.healthId))
            throw new ownership_1.HttpError(404, "Patient not found");
        return toSummary(user);
    });
}
function listPatientHospitalConnections(patientId) {
    return __awaiter(this, void 0, void 0, function* () {
        const requests = yield prisma_1.prisma.hospitalPatientRequest.findMany({
            where: { userId: patientId },
            orderBy: { createdAt: "desc" },
            take: 50,
        });
        const assignments = yield prisma_1.prisma.patientCareAssignment.findMany({
            where: {
                userId: patientId,
                status: {
                    in: [
                        client_1.CareAssignmentStatus.ASSIGNED,
                        client_1.CareAssignmentStatus.ACCEPTED,
                        client_1.CareAssignmentStatus.REASSIGNED,
                        client_1.CareAssignmentStatus.PENDING,
                    ],
                },
            },
            orderBy: { assignedAt: "desc" },
            take: 20,
        });
        return { requests, assignments };
    });
}
function listPatientAssignments(patientId) {
    return __awaiter(this, void 0, void 0, function* () {
        return prisma_1.prisma.patientCareAssignment.findMany({
            where: { userId: patientId },
            orderBy: { assignedAt: "desc" },
            take: 50,
        });
    });
}
function requestIdentityVerification(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        const outcome = yield (0, hospitalPatientRequest_service_1.findPatientByHealthId)(opts.healthId);
        if (!outcome.found || !outcome.patient) {
            throw Object.assign(new Error("Daryeel Health ID Not Found"), {
                status: 404,
                code: "HEALTH_ID_NOT_FOUND",
            });
        }
        // Expire prior pending codes for this patient/purpose
        yield prisma_1.prisma.patientIdentityVerification.updateMany({
            where: {
                userId: outcome.patient.userid,
                status: client_1.IdentityVerificationStatus.PENDING,
                purpose: opts.purpose || "HOSPITAL_CONNECTION",
            },
            data: { status: client_1.IdentityVerificationStatus.EXPIRED },
        });
        const plainCode = (0, patientIdentityVerify_1.generateIdentityCode)();
        const expiresAt = new Date(Date.now() + (0, patientIdentityVerify_1.identityExpiryMinutes)() * 60000);
        const row = yield prisma_1.prisma.patientIdentityVerification.create({
            data: {
                userId: outcome.patient.userid,
                healthId: outcome.patient.healthId,
                codeHash: (0, patientIdentityVerify_1.hashIdentityCode)(plainCode),
                expiresAt,
                requestedByTenantId: opts.tenantId || null,
                requestedByUserId: opts.actorUserId || null,
                purpose: opts.purpose || "HOSPITAL_CONNECTION",
            },
        });
        yield (0, notification_service_1.createNotification)({
            userId: outcome.patient.userid,
            title: "Your 4-digit verification code",
            body: [
                `🏥 DARYEEL HEALTH`,
                ``,
                `Your identity verification code is: ${plainCode}`,
                ``,
                `This code expires in ${(0, patientIdentityVerify_1.identityExpiryMinutes)()} minutes.`,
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
                expiresInMinutes: (0, patientIdentityVerify_1.identityExpiryMinutes)(),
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
            auditToken: (0, patientIdentityVerify_1.auditToken)(row.id),
            // Code is delivered only to the patient (IN_APP). Never expose to SaaS.
            patient: toSummary(Object.assign(Object.assign({}, outcome.result), { userid: outcome.patient.userid, healthId: outcome.patient.healthId, fullName: outcome.patient.fullName, phone: outcome.patient.phone, email: outcome.patient.email, gender: outcome.patient.gender, dateOfBirth: outcome.result.dateOfBirth, country: outcome.patient.country, region: outcome.patient.region, city: outcome.patient.city, isActive: outcome.patient.isActive, isSuspended: outcome.patient.isSuspended, role: outcome.patient.role })),
        };
    });
}
/** Patient dashboard — show active 4-digit identity codes (never exposed to SaaS). */
function listMyPendingIdentityCodes(userId) {
    return __awaiter(this, void 0, void 0, function* () {
        const now = new Date();
        // Expire stale pending rows opportunistically
        yield prisma_1.prisma.patientIdentityVerification
            .updateMany({
            where: {
                userId,
                status: client_1.IdentityVerificationStatus.PENDING,
                expiresAt: { lt: now },
            },
            data: { status: client_1.IdentityVerificationStatus.EXPIRED },
        })
            .catch(() => undefined);
        const pending = yield prisma_1.prisma.patientIdentityVerification.findMany({
            where: {
                userId,
                status: client_1.IdentityVerificationStatus.PENDING,
                expiresAt: { gt: now },
            },
            orderBy: { createdAt: "desc" },
            take: 5,
        });
        if (!pending.length)
            return [];
        const keys = pending.map((row) => `identity_verify_${row.id}`);
        const notifications = yield prisma_1.prisma.notification.findMany({
            where: {
                userId,
                idempotencyKey: { in: keys },
            },
        });
        const byKey = new Map(notifications.map((n) => [String(n.idempotencyKey || ""), n]));
        return pending
            .map((row) => {
            var _a;
            const note = byKey.get(`identity_verify_${row.id}`);
            const data = (note === null || note === void 0 ? void 0 : note.data) && typeof note.data === "object" && !Array.isArray(note.data)
                ? note.data
                : {};
            const codeFromData = String(data.code || "").trim();
            const codeFromBody = ((_a = String((note === null || note === void 0 ? void 0 : note.body) || "").match(/\b(\d{4})\b/)) === null || _a === void 0 ? void 0 : _a[1]) || "";
            const code = /^\d{4}$/.test(codeFromData)
                ? codeFromData
                : /^\d{4}$/.test(codeFromBody)
                    ? codeFromBody
                    : null;
            if (!code)
                return null;
            return {
                verificationId: row.id,
                healthId: row.healthId,
                purpose: row.purpose,
                code,
                expiresAt: row.expiresAt.toISOString(),
                createdAt: row.createdAt.toISOString(),
                notificationId: (note === null || note === void 0 ? void 0 : note.id) || null,
            };
        })
            .filter(Boolean);
    });
}
function verifyIdentityCode(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const code = String(opts.code || "").trim();
        if (!/^\d{4}$/.test(code)) {
            throw new ownership_1.HttpError(400, "Verification code must be 4 digits");
        }
        const healthId = opts.healthId
            ? (0, hospitalPatientRequest_service_1.normalizeHealthId)(opts.healthId)
            : undefined;
        const row = yield prisma_1.prisma.patientIdentityVerification.findFirst({
            where: Object.assign(Object.assign(Object.assign(Object.assign({}, (opts.verificationId ? { id: opts.verificationId } : {})), (opts.patientId ? { userId: opts.patientId } : {})), (healthId ? { healthId } : {})), { status: {
                    in: [
                        client_1.IdentityVerificationStatus.PENDING,
                        client_1.IdentityVerificationStatus.FAILED,
                    ],
                } }),
            orderBy: { createdAt: "desc" },
        });
        if (!row) {
            throw new ownership_1.HttpError(404, "No pending identity verification found");
        }
        if (row.expiresAt.getTime() < Date.now()) {
            yield prisma_1.prisma.patientIdentityVerification.update({
                where: { id: row.id },
                data: { status: client_1.IdentityVerificationStatus.EXPIRED },
            });
            throw new ownership_1.HttpError(400, "Verification code expired");
        }
        if (row.attempts >= row.maxAttempts) {
            yield prisma_1.prisma.patientIdentityVerification.update({
                where: { id: row.id },
                data: { status: client_1.IdentityVerificationStatus.FAILED },
            });
            throw new ownership_1.HttpError(429, "Too many verification attempts");
        }
        if (!(0, patientIdentityVerify_1.codesMatch)(row.codeHash, code)) {
            const updated = yield prisma_1.prisma.patientIdentityVerification.update({
                where: { id: row.id },
                data: {
                    attempts: { increment: 1 },
                    status: row.attempts + 1 >= row.maxAttempts
                        ? client_1.IdentityVerificationStatus.FAILED
                        : client_1.IdentityVerificationStatus.FAILED,
                },
            });
            // Keep PENDING until max attempts for UX — reset FAILED to PENDING if under max
            if (updated.attempts < updated.maxAttempts) {
                yield prisma_1.prisma.patientIdentityVerification.update({
                    where: { id: row.id },
                    data: { status: client_1.IdentityVerificationStatus.PENDING },
                });
            }
            throw new ownership_1.HttpError(400, "Invalid verification code");
        }
        const verified = yield prisma_1.prisma.patientIdentityVerification.update({
            where: { id: row.id },
            data: {
                status: client_1.IdentityVerificationStatus.VERIFIED,
                verifiedAt: new Date(),
                consumedAt: new Date(),
            },
        });
        // Single-use: mark CONSUMED after successful hospital consume path
        yield prisma_1.prisma.patientIdentityVerification.update({
            where: { id: row.id },
            data: { status: client_1.IdentityVerificationStatus.CONSUMED },
        });
        return {
            verified: true,
            verificationId: verified.id,
            healthId: verified.healthId,
            patientId: verified.userId,
            verifiedAt: ((_a = verified.verifiedAt) === null || _a === void 0 ? void 0 : _a.toISOString()) || new Date().toISOString(),
            purpose: verified.purpose,
            auditToken: (0, patientIdentityVerify_1.auditToken)(verified.id),
        };
    });
}
function getIdentityVerificationStatus(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const row = yield prisma_1.prisma.patientIdentityVerification.findFirst({
            where: Object.assign({ userId: opts.patientId }, (opts.verificationId ? { id: opts.verificationId } : {})),
            orderBy: { createdAt: "desc" },
        });
        if (!row)
            throw new ownership_1.HttpError(404, "Verification not found");
        return {
            verificationId: row.id,
            healthId: row.healthId,
            status: row.status,
            expiresAt: row.expiresAt.toISOString(),
            verifiedAt: ((_a = row.verifiedAt) === null || _a === void 0 ? void 0 : _a.toISOString()) || null,
            attempts: row.attempts,
            maxAttempts: row.maxAttempts,
            purpose: row.purpose,
        };
    });
}
function upsertCareAssignmentFromSaas(payload) {
    return __awaiter(this, void 0, void 0, function* () {
        const healthId = (0, hospitalPatientRequest_service_1.normalizeHealthId)(payload.healthId);
        const outcome = yield (0, hospitalPatientRequest_service_1.findPatientByHealthId)(healthId);
        if (!outcome.found) {
            throw Object.assign(new Error("Daryeel Health ID Not Found"), { status: 404 });
        }
        const userId = payload.patientId || outcome.patient.userid;
        const status = payload.status || client_1.CareAssignmentStatus.ASSIGNED;
        // Close previous active assignment for this tenant when reassigning
        if (payload.tenantId) {
            yield prisma_1.prisma.patientCareAssignment.updateMany({
                where: {
                    userId,
                    externalTenantId: payload.tenantId,
                    status: {
                        in: [
                            client_1.CareAssignmentStatus.ASSIGNED,
                            client_1.CareAssignmentStatus.ACCEPTED,
                            client_1.CareAssignmentStatus.PENDING,
                        ],
                    },
                },
                data: {
                    status: client_1.CareAssignmentStatus.REASSIGNED,
                    previousExternalDoctorId: payload.previousDoctorId || undefined,
                    reassignmentReason: payload.reason || "Reassigned by hospital",
                },
            });
        }
        const row = yield prisma_1.prisma.patientCareAssignment.create({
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
        yield prisma_1.prisma.consent
            .create({
            data: {
                userId,
                hospitalId: payload.hospitalId || payload.tenantId || null,
                hospitalName: payload.hospitalName || null,
                accessLevel: "VIEW",
                status: client_1.ConsentStatus.APPROVED,
                grantedAt: new Date(),
                appointments: true,
                purpose: "HOSPITAL_CARE_ASSIGNMENT",
                notes: `Assigned doctor ${payload.doctorName || payload.doctorId || ""}`,
            },
        })
            .catch(() => undefined);
        yield (0, notification_service_1.createNotification)({
            userId,
            title: "Doctor assigned",
            body: `🏥 DARYEEL\n\n${payload.hospitalName || "Your hospital"} assigned ${payload.doctorName || "a doctor"}${payload.department ? ` (${payload.department})` : ""} to your care.`,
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
    });
}
function listMyDoctorAssignments(userId) {
    return __awaiter(this, void 0, void 0, function* () {
        return prisma_1.prisma.patientCareAssignment.findMany({
            where: {
                userId,
                status: {
                    in: [
                        client_1.CareAssignmentStatus.ASSIGNED,
                        client_1.CareAssignmentStatus.ACCEPTED,
                        client_1.CareAssignmentStatus.REASSIGNED,
                        client_1.CareAssignmentStatus.PENDING,
                    ],
                },
            },
            orderBy: { assignedAt: "desc" },
            take: 20,
        });
    });
}
/** Patient asks hospital for a new doctor — never auto-reassigns */
function requestDoctorChange(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const row = yield prisma_1.prisma.patientCareAssignment.findFirst({
            where: { id: opts.assignmentId, userId: opts.userId },
        });
        if (!row)
            throw new ownership_1.HttpError(404, "Assignment not found");
        const note = ((_a = opts.reason) === null || _a === void 0 ? void 0 : _a.trim())
            ? `Patient requested doctor change: ${opts.reason.trim()}`
            : "Patient requested doctor change";
        const updated = yield prisma_1.prisma.patientCareAssignment.update({
            where: { id: row.id },
            data: {
                // Keep assigned doctor; flag request for hospital staff
                reassignmentReason: note,
                status: row.status === client_1.CareAssignmentStatus.ASSIGNED ||
                    row.status === client_1.CareAssignmentStatus.ACCEPTED
                    ? client_1.CareAssignmentStatus.PENDING
                    : row.status,
            },
        });
        yield (0, notification_service_1.createNotification)({
            userId: opts.userId,
            title: "Doctor change requested",
            body: `🏥 DARYEEL\n\nYour request to change doctor at ${row.hospitalName || "your hospital"} was submitted. The hospital must approve before any reassignment.`,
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
    });
}
