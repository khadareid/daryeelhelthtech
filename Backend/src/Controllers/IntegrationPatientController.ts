import { RequestHandler, Response } from "express";
import { findPatientByHealthId } from "../services/healthcare/hospitalPatientRequest.service";
import {
  getBasicPatientProfile,
  getIdentityVerificationStatus,
  listPatientAssignments,
  listPatientHospitalConnections,
  requestIdentityVerification,
  searchPatientsUnified,
  upsertCareAssignmentFromSaas,
  verifyIdentityCode,
} from "../services/healthcare/patientIdentity.service";

function httpError(res: Response, error: any, fallback: string) {
  const status = error?.status || 500;
  console.error(fallback, error?.message || error);
  res.status(status).json({
    isSuccess: false,
    message:
      process.env.NODE_ENV === "production" && status >= 500
        ? fallback
        : error?.message || fallback,
  });
}

/** GET /integrations/patients/by-health-id?healthId= — SaaS verify only; never creates users */
export const lookupPatientByHealthId: RequestHandler = async (req, res) => {
  try {
    const healthId = String(req.query.healthId || req.query.q || "").trim();
    const outcome = await findPatientByHealthId(healthId);
    const patient = outcome.patient;
    const result = outcome.result;

    res.status(200).json({
      isSuccess: true,
      found: outcome.found,
      message: outcome.found ? "OK" : outcome.message,
      patient,
      result: result ?? patient,
      data: {
        found: outcome.found,
        patient,
        result,
      },
    });
  } catch (error) {
    httpError(res, error, "Failed to look up patient by Health ID");
  }
};

/** GET /integrations/patients/search?q= — identity discovery only */
export const searchPatients: RequestHandler = async (req, res) => {
  try {
    const q = String(req.query.q || req.query.search || "").trim();
    const limit = Number(req.query.limit || 20);
    const data = await searchPatientsUnified(q, limit);
    res.status(200).json({
      isSuccess: true,
      message: "OK",
      result: data,
      data,
    });
  } catch (error) {
    httpError(res, error, "Failed to search patients");
  }
};

/** GET /integrations/patients/verify/:healthId */
export const verifyPatientHealthId: RequestHandler = async (req, res) => {
  try {
    const healthId = String(req.params.healthId || "").trim();
    const outcome = await findPatientByHealthId(healthId);
    res.status(200).json({
      isSuccess: true,
      found: outcome.found,
      message: outcome.message,
      patient: outcome.patient,
      result: outcome.result ?? outcome.patient,
      data: outcome,
    });
  } catch (error) {
    httpError(res, error, "Failed to verify Health ID");
  }
};

/** GET /integrations/patients/:id/profile — basic identity only */
export const getPatientProfile: RequestHandler = async (req, res) => {
  try {
    const profile = await getBasicPatientProfile(String(req.params.id));
    res.status(200).json({ isSuccess: true, result: profile, data: profile });
  } catch (error) {
    httpError(res, error, "Failed to load patient profile");
  }
};

/** GET /integrations/patients/:id/connections */
export const getPatientConnections: RequestHandler = async (req, res) => {
  try {
    const data = await listPatientHospitalConnections(String(req.params.id));
    res.status(200).json({ isSuccess: true, result: data, data });
  } catch (error) {
    httpError(res, error, "Failed to load patient connections");
  }
};

/** GET /integrations/patients/:id/assignments */
export const getPatientAssignments: RequestHandler = async (req, res) => {
  try {
    const data = await listPatientAssignments(String(req.params.id));
    res.status(200).json({ isSuccess: true, result: data, data });
  } catch (error) {
    httpError(res, error, "Failed to load patient assignments");
  }
};

/** POST /integrations/patients/:id/verification/request */
export const requestPatientVerification: RequestHandler = async (req, res) => {
  try {
    const patientId = String(req.params.id || "").trim();
    const healthId = String(req.body?.healthId || req.query.healthId || "").trim();
    const profile = patientId
      ? await getBasicPatientProfile(patientId).catch(() => null)
      : null;
    const data = await requestIdentityVerification({
      healthId: healthId || profile?.healthId || "",
      tenantId: req.body?.tenantId || null,
      actorUserId: req.body?.actorUserId || null,
      purpose: req.body?.purpose || "HOSPITAL_CONNECTION",
    });
    res.status(201).json({
      isSuccess: true,
      message: "Verification code sent to patient",
      result: data,
      data,
    });
  } catch (error) {
    httpError(res, error, "Failed to request identity verification");
  }
};

/** POST /integrations/patients/verification/request (by healthId body) */
export const requestPatientVerificationByHealthId: RequestHandler = async (
  req,
  res
) => {
  try {
    const data = await requestIdentityVerification({
      healthId: String(req.body?.healthId || "").trim(),
      tenantId: req.body?.tenantId || null,
      actorUserId: req.body?.actorUserId || null,
      purpose: req.body?.purpose || "HOSPITAL_CONNECTION",
    });
    res.status(201).json({
      isSuccess: true,
      message: "Verification code sent to patient",
      result: data,
      data,
    });
  } catch (error) {
    httpError(res, error, "Failed to request identity verification");
  }
};

/** POST /integrations/patients/:id/verification/verify */
export const verifyPatientVerification: RequestHandler = async (req, res) => {
  try {
    const data = await verifyIdentityCode({
      patientId: String(req.params.id || "").trim() || undefined,
      healthId: req.body?.healthId,
      verificationId: req.body?.verificationId,
      code: String(req.body?.code || req.body?.verificationCode || ""),
      tenantId: req.body?.tenantId || null,
      actorUserId: req.body?.actorUserId || null,
    });
    res.status(200).json({
      isSuccess: true,
      message: "Patient identity verified",
      result: data,
      data,
    });
  } catch (error) {
    httpError(res, error, "Failed to verify identity code");
  }
};

/** GET /integrations/patients/:id/verification/status */
export const getPatientVerificationStatus: RequestHandler = async (req, res) => {
  try {
    const data = await getIdentityVerificationStatus({
      patientId: String(req.params.id),
      verificationId:
        typeof req.query.verificationId === "string"
          ? req.query.verificationId
          : undefined,
    });
    res.status(200).json({ isSuccess: true, result: data, data });
  } catch (error) {
    httpError(res, error, "Failed to load verification status");
  }
};

/** POST /integrations/patients/assignments — SaaS → Healthtech doctor assignment sync */
export const syncPatientAssignment: RequestHandler = async (req, res) => {
  try {
    const row = await upsertCareAssignmentFromSaas(req.body || {});
    res.status(201).json({
      isSuccess: true,
      message: "Assignment synced",
      result: row,
      data: row,
    });
  } catch (error) {
    httpError(res, error, "Failed to sync patient assignment");
  }
};
