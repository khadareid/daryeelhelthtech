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
exports.syncPatientAssignment = exports.getPatientVerificationStatus = exports.verifyPatientVerification = exports.requestPatientVerificationByHealthId = exports.requestPatientVerification = exports.getPatientAssignments = exports.getPatientConnections = exports.getPatientProfile = exports.verifyPatientHealthId = exports.searchPatients = exports.lookupPatientByHealthId = void 0;
const hospitalPatientRequest_service_1 = require("../services/healthcare/hospitalPatientRequest.service");
const patientIdentity_service_1 = require("../services/healthcare/patientIdentity.service");
function httpError(res, error, fallback) {
    const status = (error === null || error === void 0 ? void 0 : error.status) || 500;
    console.error(fallback, (error === null || error === void 0 ? void 0 : error.message) || error);
    res.status(status).json({
        isSuccess: false,
        message: process.env.NODE_ENV === "production" && status >= 500
            ? fallback
            : (error === null || error === void 0 ? void 0 : error.message) || fallback,
    });
}
/** GET /integrations/patients/by-health-id?healthId= — SaaS verify only; never creates users */
const lookupPatientByHealthId = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const healthId = String(req.query.healthId || req.query.q || "").trim();
        const outcome = yield (0, hospitalPatientRequest_service_1.findPatientByHealthId)(healthId);
        const patient = outcome.patient;
        const result = outcome.result;
        res.status(200).json({
            isSuccess: true,
            found: outcome.found,
            message: outcome.found ? "OK" : outcome.message,
            patient,
            result: result !== null && result !== void 0 ? result : patient,
            data: {
                found: outcome.found,
                patient,
                result,
            },
        });
    }
    catch (error) {
        httpError(res, error, "Failed to look up patient by Health ID");
    }
});
exports.lookupPatientByHealthId = lookupPatientByHealthId;
/** GET /integrations/patients/search?q= — identity discovery only */
const searchPatients = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const q = String(req.query.q || req.query.search || "").trim();
        const limit = Number(req.query.limit || 20);
        const data = yield (0, patientIdentity_service_1.searchPatientsUnified)(q, limit);
        res.status(200).json({
            isSuccess: true,
            message: "OK",
            result: data,
            data,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to search patients");
    }
});
exports.searchPatients = searchPatients;
/** GET /integrations/patients/verify/:healthId */
const verifyPatientHealthId = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const healthId = String(req.params.healthId || "").trim();
        const outcome = yield (0, hospitalPatientRequest_service_1.findPatientByHealthId)(healthId);
        res.status(200).json({
            isSuccess: true,
            found: outcome.found,
            message: outcome.message,
            patient: outcome.patient,
            result: (_a = outcome.result) !== null && _a !== void 0 ? _a : outcome.patient,
            data: outcome,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to verify Health ID");
    }
});
exports.verifyPatientHealthId = verifyPatientHealthId;
/** GET /integrations/patients/:id/profile — basic identity only */
const getPatientProfile = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const profile = yield (0, patientIdentity_service_1.getBasicPatientProfile)(String(req.params.id));
        res.status(200).json({ isSuccess: true, result: profile, data: profile });
    }
    catch (error) {
        httpError(res, error, "Failed to load patient profile");
    }
});
exports.getPatientProfile = getPatientProfile;
/** GET /integrations/patients/:id/connections */
const getPatientConnections = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const data = yield (0, patientIdentity_service_1.listPatientHospitalConnections)(String(req.params.id));
        res.status(200).json({ isSuccess: true, result: data, data });
    }
    catch (error) {
        httpError(res, error, "Failed to load patient connections");
    }
});
exports.getPatientConnections = getPatientConnections;
/** GET /integrations/patients/:id/assignments */
const getPatientAssignments = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const data = yield (0, patientIdentity_service_1.listPatientAssignments)(String(req.params.id));
        res.status(200).json({ isSuccess: true, result: data, data });
    }
    catch (error) {
        httpError(res, error, "Failed to load patient assignments");
    }
});
exports.getPatientAssignments = getPatientAssignments;
/** POST /integrations/patients/:id/verification/request */
const requestPatientVerification = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    try {
        const patientId = String(req.params.id || "").trim();
        const healthId = String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.healthId) || req.query.healthId || "").trim();
        const profile = patientId
            ? yield (0, patientIdentity_service_1.getBasicPatientProfile)(patientId).catch(() => null)
            : null;
        const data = yield (0, patientIdentity_service_1.requestIdentityVerification)({
            healthId: healthId || (profile === null || profile === void 0 ? void 0 : profile.healthId) || "",
            tenantId: ((_b = req.body) === null || _b === void 0 ? void 0 : _b.tenantId) || null,
            actorUserId: ((_c = req.body) === null || _c === void 0 ? void 0 : _c.actorUserId) || null,
            purpose: ((_d = req.body) === null || _d === void 0 ? void 0 : _d.purpose) || "HOSPITAL_CONNECTION",
        });
        res.status(201).json({
            isSuccess: true,
            message: "Verification code sent to patient",
            result: data,
            data,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to request identity verification");
    }
});
exports.requestPatientVerification = requestPatientVerification;
/** POST /integrations/patients/verification/request (by healthId body) */
const requestPatientVerificationByHealthId = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    try {
        const data = yield (0, patientIdentity_service_1.requestIdentityVerification)({
            healthId: String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.healthId) || "").trim(),
            tenantId: ((_b = req.body) === null || _b === void 0 ? void 0 : _b.tenantId) || null,
            actorUserId: ((_c = req.body) === null || _c === void 0 ? void 0 : _c.actorUserId) || null,
            purpose: ((_d = req.body) === null || _d === void 0 ? void 0 : _d.purpose) || "HOSPITAL_CONNECTION",
        });
        res.status(201).json({
            isSuccess: true,
            message: "Verification code sent to patient",
            result: data,
            data,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to request identity verification");
    }
});
exports.requestPatientVerificationByHealthId = requestPatientVerificationByHealthId;
/** POST /integrations/patients/:id/verification/verify */
const verifyPatientVerification = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    try {
        const data = yield (0, patientIdentity_service_1.verifyIdentityCode)({
            patientId: String(req.params.id || "").trim() || undefined,
            healthId: (_a = req.body) === null || _a === void 0 ? void 0 : _a.healthId,
            verificationId: (_b = req.body) === null || _b === void 0 ? void 0 : _b.verificationId,
            code: String(((_c = req.body) === null || _c === void 0 ? void 0 : _c.code) || ((_d = req.body) === null || _d === void 0 ? void 0 : _d.verificationCode) || ""),
            tenantId: ((_e = req.body) === null || _e === void 0 ? void 0 : _e.tenantId) || null,
            actorUserId: ((_f = req.body) === null || _f === void 0 ? void 0 : _f.actorUserId) || null,
        });
        res.status(200).json({
            isSuccess: true,
            message: "Patient identity verified",
            result: data,
            data,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to verify identity code");
    }
});
exports.verifyPatientVerification = verifyPatientVerification;
/** GET /integrations/patients/:id/verification/status */
const getPatientVerificationStatus = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const data = yield (0, patientIdentity_service_1.getIdentityVerificationStatus)({
            patientId: String(req.params.id),
            verificationId: typeof req.query.verificationId === "string"
                ? req.query.verificationId
                : undefined,
        });
        res.status(200).json({ isSuccess: true, result: data, data });
    }
    catch (error) {
        httpError(res, error, "Failed to load verification status");
    }
});
exports.getPatientVerificationStatus = getPatientVerificationStatus;
/** POST /integrations/patients/assignments — SaaS → Healthtech doctor assignment sync */
const syncPatientAssignment = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const row = yield (0, patientIdentity_service_1.upsertCareAssignmentFromSaas)(req.body || {});
        res.status(201).json({
            isSuccess: true,
            message: "Assignment synced",
            result: row,
            data: row,
        });
    }
    catch (error) {
        httpError(res, error, "Failed to sync patient assignment");
    }
});
exports.syncPatientAssignment = syncPatientAssignment;
