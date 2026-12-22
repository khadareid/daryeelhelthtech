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
exports.cloudinary = void 0;
exports.isCloudinaryConfigured = isCloudinaryConfigured;
exports.getCloudinaryFolder = getCloudinaryFolder;
exports.uploadImageBuffer = uploadImageBuffer;
const cloudinary_1 = require("cloudinary");
Object.defineProperty(exports, "cloudinary", { enumerable: true, get: function () { return cloudinary_1.v2; } });
const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
function isCloudinaryConfigured() {
    return Boolean(cloudName && apiKey && apiSecret);
}
function getCloudinaryFolder(subfolder = "uploads") {
    const root = String(process.env.CLOUDINARY_FOLDER || "daryeel-health").trim();
    return `${root}/${subfolder}`.replace(/\/+/g, "/");
}
if (isCloudinaryConfigured()) {
    cloudinary_1.v2.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
    });
}
function uploadImageBuffer(buffer, opts) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!isCloudinaryConfigured()) {
            throw Object.assign(new Error("Cloudinary is not configured"), {
                status: 503,
            });
        }
        const folder = (opts === null || opts === void 0 ? void 0 : opts.folder) || getCloudinaryFolder("images");
        const result = yield new Promise((resolve, reject) => {
            const stream = cloudinary_1.v2.uploader.upload_stream({
                folder,
                resource_type: "image",
                public_id: opts === null || opts === void 0 ? void 0 : opts.publicId,
                overwrite: true,
                unique_filename: !(opts === null || opts === void 0 ? void 0 : opts.publicId),
                use_filename: Boolean(opts === null || opts === void 0 ? void 0 : opts.filename),
                filename_override: opts === null || opts === void 0 ? void 0 : opts.filename,
            }, (err, uploaded) => {
                if (err || !uploaded) {
                    reject(err || new Error("Cloudinary upload failed"));
                    return;
                }
                resolve({
                    url: uploaded.url,
                    secureUrl: uploaded.secure_url,
                    publicId: uploaded.public_id,
                    width: uploaded.width,
                    height: uploaded.height,
                    format: uploaded.format,
                    bytes: uploaded.bytes,
                    resourceType: uploaded.resource_type,
                });
            });
            stream.end(buffer);
        });
        return result;
    });
}
