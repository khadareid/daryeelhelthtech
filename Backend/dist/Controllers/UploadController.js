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
exports.uploadImage = uploadImage;
exports.cloudinaryStatus = cloudinaryStatus;
const cloudinary_1 = require("../lib/cloudinary");
function uploadImage(req, res) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        try {
            if (!(0, cloudinary_1.isCloudinaryConfigured)()) {
                return res.status(503).json({
                    isSuccess: false,
                    message: "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
                });
            }
            const file = req.file;
            if (!((_a = file === null || file === void 0 ? void 0 : file.buffer) === null || _a === void 0 ? void 0 : _a.length)) {
                return res.status(400).json({
                    isSuccess: false,
                    message: "Image file is required (field name: file)",
                });
            }
            if (!String(file.mimetype || "").startsWith("image/")) {
                return res.status(400).json({
                    isSuccess: false,
                    message: "Only image uploads are allowed",
                });
            }
            const folderHint = String(((_b = req.body) === null || _b === void 0 ? void 0 : _b.folder) || ((_c = req.query) === null || _c === void 0 ? void 0 : _c.folder) || "images")
                .trim()
                .replace(/[^a-zA-Z0-9/_-]/g, "");
            const uploaded = yield (0, cloudinary_1.uploadImageBuffer)(file.buffer, {
                folder: (0, cloudinary_1.getCloudinaryFolder)(folderHint || "images"),
                filename: file.originalname,
            });
            return res.status(200).json({
                isSuccess: true,
                message: "Image uploaded",
                data: {
                    url: uploaded.secureUrl || uploaded.url,
                    secureUrl: uploaded.secureUrl,
                    publicId: uploaded.publicId,
                    width: uploaded.width,
                    height: uploaded.height,
                    format: uploaded.format,
                    bytes: uploaded.bytes,
                },
                result: {
                    url: uploaded.secureUrl || uploaded.url,
                    secureUrl: uploaded.secureUrl,
                    publicId: uploaded.publicId,
                },
            });
        }
        catch (error) {
            const err = error;
            return res.status(err.status || 500).json({
                isSuccess: false,
                message: err.message || "Upload failed",
            });
        }
    });
}
function cloudinaryStatus(_req, res) {
    return res.status(200).json({
        isSuccess: true,
        data: {
            configured: (0, cloudinary_1.isCloudinaryConfigured)(),
            cloudName: process.env.CLOUDINARY_CLOUD_NAME || null,
            folder: process.env.CLOUDINARY_FOLDER || "daryeel-health",
            uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || null,
        },
    });
}
