import { Router } from "express";
import { create, getOne, list, update, verify } from "../Controllers/PaymentController";
import { decodeToken } from "../helpers/middleware/VerifyToken";

const router = Router();
router.use(decodeToken);
router.get("/", list);
router.get("/:id", getOne);
router.post("/", create);
router.post("/:id/verify", verify);
router.patch("/:id", update);
router.put("/:id", update);
export default router;
