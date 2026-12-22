import { Router } from "express";
import {
  getMine,
  upsertMine,
  verifyPublic,
} from "../Controllers/EmergencyCardController";
import { decodeToken } from "../helpers/middleware/VerifyToken";

const router = Router();

/** Public verify — QR encodes this token path only (no PII in the code). */
router.get("/verify/:token", verifyPublic);

router.use(decodeToken);
router.get("/", getMine);
router.put("/", upsertMine);
router.post("/", upsertMine);

export default router;
