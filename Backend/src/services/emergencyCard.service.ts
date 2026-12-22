import { BloodType, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { generateCardNumber } from "../utils/codes";
import { HttpError } from "../utils/ownership";
import { optionalString } from "../utils/validation";

const VERIFY_PATH = "/verify/health-id";

function buildVerifyPath(cardNumber: string) {
  return `${VERIFY_PATH}/${encodeURIComponent(cardNumber)}`;
}

function displayNameSafe(fullName?: string | null) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Member";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

export const getEmergencyCard = async (userId: string) => {
  return ensureEmergencyCard(userId);
};

/** Ensure every patient has an opaque cardNumber used as QR verify token. */
export const ensureEmergencyCard = async (userId: string) => {
  const existing = await prisma.emergencyCard.findUnique({
    where: { userId },
  });
  if (existing) {
    if (!existing.qrCode) {
      return prisma.emergencyCard.update({
        where: { userId },
        data: {
          qrCode: buildVerifyPath(existing.cardNumber),
          lastUpdatedAt: new Date(),
        },
      });
    }
    return existing;
  }

  const profile = await prisma.medicalProfile.findUnique({ where: { userId } });
  const cardNumber = generateCardNumber();
  return prisma.emergencyCard.create({
    data: {
      userId,
      cardNumber,
      bloodType: profile?.bloodType || BloodType.UNKNOWN,
      qrCode: buildVerifyPath(cardNumber),
      isActive: true,
    },
  });
};

/**
 * Public verify by opaque card token (EMG-…).
 * Never returns email, phone, userId, healthId, or full clinical charts.
 */
export const verifyEmergencyCardByToken = async (
  token: string,
  meta?: { ipAddress?: string; userAgent?: string; location?: string }
) => {
  const cardNumber = String(token || "").trim().toUpperCase();
  if (!cardNumber || cardNumber.length < 6) {
    throw new HttpError(400, "Invalid verification token");
  }

  const card = await prisma.emergencyCard.findUnique({
    where: { cardNumber },
    include: {
      user: {
        select: {
          fullName: true,
          isActive: true,
          isSuspended: true,
          deletedAt: true,
        },
      },
    },
  });

  if (!card || !card.isActive || card.user.deletedAt || card.user.isSuspended) {
    throw new HttpError(404, "Health ID card not found or inactive");
  }

  await prisma.emergencyCardScan.create({
    data: {
      cardId: card.id,
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
      location: meta?.location || null,
    },
  });

  const blood =
    card.bloodType && card.bloodType !== BloodType.UNKNOWN
      ? String(card.bloodType).replace(/_/g, " ")
      : null;

  return {
    verified: true,
    brand: "Daryeel Health",
    cardToken: card.cardNumber,
    memberStatus: card.user.isActive ? "Active" : "Inactive",
    displayName: displayNameSafe(card.user.fullName),
    bloodType: blood,
    allergiesSummary: card.allergiesSummary || null,
    conditionsSummary: card.conditionsSummary || null,
    emergencyContactName: card.emergencyContactName || null,
    emergencyContactPhone: card.emergencyContactPhone || null,
    verifiedAt: new Date().toISOString(),
  };
};

export const upsertEmergencyCard = async (
  userId: string,
  body: Record<string, unknown>
) => {
  const existing = await prisma.emergencyCard.findUnique({ where: { userId } });

  const data: Prisma.EmergencyCardUpdateInput = {
    lastUpdatedAt: new Date(),
  };

  if (body.bloodType !== undefined) {
    const bt = String(body.bloodType) as BloodType;
    if (!Object.values(BloodType).includes(bt)) {
      throw new HttpError(400, "Invalid bloodType");
    }
    data.bloodType = bt;
  }
  if (body.emergencyContactName !== undefined) {
    data.emergencyContactName =
      optionalString(body.emergencyContactName) ?? null;
  }
  if (body.emergencyContactPhone !== undefined) {
    data.emergencyContactPhone =
      optionalString(body.emergencyContactPhone) ?? null;
  }
  if (body.allergiesSummary !== undefined) {
    data.allergiesSummary = optionalString(body.allergiesSummary) ?? null;
  }
  if (body.conditionsSummary !== undefined) {
    data.conditionsSummary = optionalString(body.conditionsSummary) ?? null;
  }
  if (body.medicationsSummary !== undefined) {
    data.medicationsSummary = optionalString(body.medicationsSummary) ?? null;
  }
  if (body.doctorNotes !== undefined) {
    data.doctorNotes = optionalString(body.doctorNotes) ?? null;
  }
  if (body.qrCode !== undefined) {
    data.qrCode = optionalString(body.qrCode) ?? null;
  }
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

  if (existing) {
    return prisma.emergencyCard.update({
      where: { userId },
      data,
    });
  }

  const cardNumber =
    optionalString(body.cardNumber) || generateCardNumber();

  return prisma.emergencyCard.create({
    data: {
      userId,
      cardNumber,
      bloodType: (data.bloodType as BloodType) || BloodType.UNKNOWN,
      emergencyContactName:
        (data.emergencyContactName as string) ?? null,
      emergencyContactPhone:
        (data.emergencyContactPhone as string) ?? null,
      allergiesSummary: (data.allergiesSummary as string) ?? null,
      conditionsSummary: (data.conditionsSummary as string) ?? null,
      medicationsSummary: (data.medicationsSummary as string) ?? null,
      doctorNotes: (data.doctorNotes as string) ?? null,
      qrCode:
        (data.qrCode as string) || buildVerifyPath(cardNumber),
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
    },
  });
};
