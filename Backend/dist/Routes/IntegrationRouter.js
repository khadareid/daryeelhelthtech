"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const IntegrationAuth_1 = require("../helpers/middleware/IntegrationAuth");
const IntegrationPatientController_1 = require("../Controllers/IntegrationPatientController");
const router = (0, express_1.Router)();
router.use(IntegrationAuth_1.requireIntegrationKey);
/** SaaS Health ID verification — read-only, never creates patients */
router.get("/patients/by-health-id", IntegrationPatientController_1.lookupPatientByHealthId);
/** Unified Patient Search — identity discovery only (no medical records) */
router.get("/patients/search", IntegrationPatientController_1.searchPatients);
router.get("/patients/verify/:healthId", IntegrationPatientController_1.verifyPatientHealthId);
router.get("/patients/:id/profile", IntegrationPatientController_1.getPatientProfile);
router.get("/patients/:id/connections", IntegrationPatientController_1.getPatientConnections);
router.get("/patients/:id/assignments", IntegrationPatientController_1.getPatientAssignments);
router.post("/patients/verification/request", IntegrationPatientController_1.requestPatientVerificationByHealthId);
router.post("/patients/:id/verification/request", IntegrationPatientController_1.requestPatientVerification);
router.post("/patients/:id/verification/verify", IntegrationPatientController_1.verifyPatientVerification);
router.get("/patients/:id/verification/status", IntegrationPatientController_1.getPatientVerificationStatus);
router.post("/patients/assignments", IntegrationPatientController_1.syncPatientAssignment);
exports.default = router;
