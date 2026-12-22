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
exports.upsertEmergencyCard = exports.verifyEmergencyCardByToken = exports.ensureEmergencyCard = exports.getEmergencyCard = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = require("../lib/prisma");
const codes_1 = require("../utils/codes");
const ownership_1 = require("../utils/ownership");
const validation_1 = require("../utils/validation");
const VERIFY_PATH = "/verify/health-id";
function buildVerifyPath(cardNumber) {
    return `${VERIFY_PATH}/${encodeURIComponent(cardNumber)}`;
}
function displayNameSafe(fullName) {
    const parts = String(fullName || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0)
        return "Member";
    if (parts.length === 1)
        return parts[0];
    return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}
const getEmergencyCard = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    return (0, exports.ensureEmergencyCard)(userId);
});
exports.getEmergencyCard = getEmergencyCard;
/** Ensure every patient has an opaque cardNumber used as QR verify token. */
const ensureEmergencyCard = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    const existing = yield prisma_1.prisma.emergencyCard.findUnique({
        where: { userId },
    });
    if (existing) {
        if (!existing.qrCode) {
            return prisma_1.prisma.emergencyCard.update({
                where: { userId },
                data: {
                    qrCode: buildVerifyPath(existing.cardNumber),
                    lastUpdatedAt: new Date(),
                },
            });
        }
        return existing;
    }
    const profile = yield prisma_1.prisma.medicalProfile.findUnique({ where: { userId } });
    const cardNumber = (0, codes_1.generateCardNumber)();
    return prisma_1.prisma.emergencyCard.create({
        data: {
            userId,
            cardNumber,
            bloodType: (profile === null || profile === void 0 ? void 0 : profile.bloodType) || client_1.BloodType.UNKNOWN,
            qrCode: buildVerifyPath(cardNumber),
            isActive: true,
        },
    });
});
exports.ensureEmergencyCard = ensureEmergencyCard;
/**
 * Public verify by opaque card token (EMG-…).
 * Never returns email, phone, userId, healthId, or full clinical charts.
 */
const verifyEmergencyCardByToken = (token, meta) => __awaiter(void 0, void 0, void 0, function* () {
    const cardNumber = String(token || "").trim().toUpperCase();
    if (!cardNumber || cardNumber.length < 6) {
        throw new ownership_1.HttpError(400, "Invalid verification token");
    }
    const card = yield prisma_1.prisma.emergencyCard.findUnique({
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
        throw new ownership_1.HttpError(404, "Health ID card not found or inactive");
    }
    yield prisma_1.prisma.emergencyCardScan.create({
        data: {
            cardId: card.id,
            ipAddress: (meta === null || meta === void 0 ? void 0 : meta.ipAddress) || null,
            userAgent: (meta === null || meta === void 0 ? void 0 : meta.userAgent) || null,
            location: (meta === null || meta === void 0 ? void 0 : meta.location) || null,
        },
    });
    const blood = card.bloodType && card.bloodType !== client_1.BloodType.UNKNOWN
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
});
exports.verifyEmergencyCardByToken = verifyEmergencyCardByToken;
const upsertEmergencyCard = (userId, body) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
    const existing = yield prisma_1.prisma.emergencyCard.findUnique({ where: { userId } });
    const data = {
        lastUpdatedAt: new Date(),
    };
    if (body.bloodType !== undefined) {
        const bt = String(body.bloodType);
        if (!Object.values(client_1.BloodType).includes(bt)) {
            throw new ownership_1.HttpError(400, "Invalid bloodType");
        }
        data.bloodType = bt;
    }
    if (body.emergencyContactName !== undefined) {
        data.emergencyContactName =
            (_a = (0, validation_1.optionalString)(body.emergencyContactName)) !== null && _a !== void 0 ? _a : null;
    }
    if (body.emergencyContactPhone !== undefined) {
        data.emergencyContactPhone =
            (_b = (0, validation_1.optionalString)(body.emergencyContactPhone)) !== null && _b !== void 0 ? _b : null;
    }
    if (body.allergiesSummary !== undefined) {
        data.allergiesSummary = (_c = (0, validation_1.optionalString)(body.allergiesSummary)) !== null && _c !== void 0 ? _c : null;
    }
    if (body.conditionsSummary !== undefined) {
        data.conditionsSummary = (_d = (0, validation_1.optionalString)(body.conditionsSummary)) !== null && _d !== void 0 ? _d : null;
    }
    if (body.medicationsSummary !== undefined) {
        data.medicationsSummary = (_e = (0, validation_1.optionalString)(body.medicationsSummary)) !== null && _e !== void 0 ? _e : null;
    }
    if (body.doctorNotes !== undefined) {
        data.doctorNotes = (_f = (0, validation_1.optionalString)(body.doctorNotes)) !== null && _f !== void 0 ? _f : null;
    }
    if (body.qrCode !== undefined) {
        data.qrCode = (_g = (0, validation_1.optionalString)(body.qrCode)) !== null && _g !== void 0 ? _g : null;
    }
    if (body.isActive !== undefined)
        data.isActive = Boolean(body.isActive);
    if (existing) {
        return prisma_1.prisma.emergencyCard.update({
            where: { userId },
            data,
        });
    }
    const cardNumber = (0, validation_1.optionalString)(body.cardNumber) || (0, codes_1.generateCardNumber)();
    return prisma_1.prisma.emergencyCard.create({
        data: {
            userId,
            cardNumber,
            bloodType: data.bloodType || client_1.BloodType.UNKNOWN,
            emergencyContactName: (_h = data.emergencyContactName) !== null && _h !== void 0 ? _h : null,
            emergencyContactPhone: (_j = data.emergencyContactPhone) !== null && _j !== void 0 ? _j : null,
            allergiesSummary: (_k = data.allergiesSummary) !== null && _k !== void 0 ? _k : null,
            conditionsSummary: (_l = data.conditionsSummary) !== null && _l !== void 0 ? _l : null,
            medicationsSummary: (_m = data.medicationsSummary) !== null && _m !== void 0 ? _m : null,
            doctorNotes: (_o = data.doctorNotes) !== null && _o !== void 0 ? _o : null,
            qrCode: data.qrCode || buildVerifyPath(cardNumber),
            isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
        },
    });
});
exports.upsertEmergencyCard = upsertEmergencyCard;
