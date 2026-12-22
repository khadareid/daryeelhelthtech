import type { Request, Response } from "express";
import {
  getCloudinaryFolder,
  isCloudinaryConfigured,
  uploadImageBuffer,
} from "../lib/cloudinary";

export async function uploadImage(req: Request, res: Response) {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        isSuccess: false,
        message:
          "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
      });
    }

    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file?.buffer?.length) {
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

    const folderHint = String(req.body?.folder || req.query?.folder || "images")
      .trim()
      .replace(/[^a-zA-Z0-9/_-]/g, "");
    const uploaded = await uploadImageBuffer(file.buffer, {
      folder: getCloudinaryFolder(folderHint || "images"),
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
  } catch (error: unknown) {
    const err = error as { message?: string; status?: number };
    return res.status(err.status || 500).json({
      isSuccess: false,
      message: err.message || "Upload failed",
    });
  }
}

export function cloudinaryStatus(_req: Request, res: Response) {
  return res.status(200).json({
    isSuccess: true,
    data: {
      configured: isCloudinaryConfigured(),
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || null,
      folder: process.env.CLOUDINARY_FOLDER || "daryeel-health",
      uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || null,
    },
  });
}
