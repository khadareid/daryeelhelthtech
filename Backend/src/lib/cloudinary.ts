import { v2 as cloudinary } from "cloudinary";

const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();

export function isCloudinaryConfigured() {
  return Boolean(cloudName && apiKey && apiSecret);
}

export function getCloudinaryFolder(subfolder = "uploads") {
  const root = String(process.env.CLOUDINARY_FOLDER || "daryeel-health").trim();
  return `${root}/${subfolder}`.replace(/\/+/g, "/");
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

export { cloudinary };

export type CloudinaryUploadResult = {
  url: string;
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
  resourceType?: string;
};

export async function uploadImageBuffer(
  buffer: Buffer,
  opts?: {
    folder?: string;
    publicId?: string;
    filename?: string;
  }
): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryConfigured()) {
    throw Object.assign(new Error("Cloudinary is not configured"), {
      status: 503,
    });
  }

  const folder = opts?.folder || getCloudinaryFolder("images");

  const result = await new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        public_id: opts?.publicId,
        overwrite: true,
        unique_filename: !opts?.publicId,
        use_filename: Boolean(opts?.filename),
        filename_override: opts?.filename,
      },
      (err, uploaded) => {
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
      }
    );
    stream.end(buffer);
  });

  return result;
}
