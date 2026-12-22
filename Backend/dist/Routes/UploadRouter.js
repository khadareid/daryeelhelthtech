"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const VerifyToken_1 = require("../helpers/middleware/VerifyToken");
const UploadController_1 = require("../Controllers/UploadController");
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
});
const router = (0, express_1.Router)();
router.use(VerifyToken_1.decodeToken);
router.get("/status", UploadController_1.cloudinaryStatus);
router.post("/image", upload.single("file"), UploadController_1.uploadImage);
exports.default = router;
