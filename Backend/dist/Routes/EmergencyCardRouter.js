"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const EmergencyCardController_1 = require("../Controllers/EmergencyCardController");
const VerifyToken_1 = require("../helpers/middleware/VerifyToken");
const router = (0, express_1.Router)();
/** Public verify — QR encodes this token path only (no PII in the code). */
router.get("/verify/:token", EmergencyCardController_1.verifyPublic);
router.use(VerifyToken_1.decodeToken);
router.get("/", EmergencyCardController_1.getMine);
router.put("/", EmergencyCardController_1.upsertMine);
router.post("/", EmergencyCardController_1.upsertMine);
exports.default = router;
