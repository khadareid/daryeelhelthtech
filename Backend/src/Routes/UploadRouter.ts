import { Router, type RequestHandler } from "express";
import multer from "multer";
import { decodeToken } from "../helpers/middleware/VerifyToken";
import { cloudinaryStatus, uploadImage } from "../Controllers/UploadController";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const router = Router();

router.use(decodeToken as unknown as RequestHandler);
router.get("/status", cloudinaryStatus as unknown as RequestHandler);
router.post(
  "/image",
  upload.single("file") as unknown as RequestHandler,
  uploadImage as unknown as RequestHandler
);

export default router;
