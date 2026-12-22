import { Router } from "express";
import { requireIntegrationKey } from "../helpers/middleware/IntegrationAuth";
import {
  getPatientAssignments,
  getPatientConnections,
  getPatientProfile,
  getPatientVerificationStatus,
  lookupPatientByHealthId,
  requestPatientVerification,
  requestPatientVerificationByHealthId,
  searchPatients,
  syncPatientAssignment,
  verifyPatientHealthId,
  verifyPatientVerification,
} from "../Controllers/IntegrationPatientController";

const router = Router();

router.use(requireIntegrationKey);

/** SaaS Health ID verification — read-only, never creates patients */
router.get("/patients/by-health-id", lookupPatientByHealthId);

/** Unified Patient Search — identity discovery only (no medical records) */
router.get("/patients/search", searchPatients);
router.get("/patients/verify/:healthId", verifyPatientHealthId);

router.get("/patients/:id/profile", getPatientProfile);
router.get("/patients/:id/connections", getPatientConnections);
router.get("/patients/:id/assignments", getPatientAssignments);

router.post("/patients/verification/request", requestPatientVerificationByHealthId);
router.post("/patients/:id/verification/request", requestPatientVerification);
router.post("/patients/:id/verification/verify", verifyPatientVerification);
router.get("/patients/:id/verification/status", getPatientVerificationStatus);

router.post("/patients/assignments", syncPatientAssignment);

export default router;
