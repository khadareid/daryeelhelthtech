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
exports.verifyPaymentCode = exports.updatePayment = exports.createPayment = exports.getPayment = exports.listPayments = void 0;
const client_1 = require("@prisma/client");
const rbac_1 = require("../helpers/middleware/rbac");
const prisma_1 = require("../lib/prisma");
const notification_service_1 = require("./notification.service");
const codes_1 = require("../utils/codes");
const ownership_1 = require("../utils/ownership");
const paymentVerify_1 = require("../utils/paymentVerify");
const pagination_1 = require("../utils/pagination");
const validation_1 = require("../utils/validation");
const listPayments = (actor, query) => __awaiter(void 0, void 0, void 0, function* () {
    const { page, limit, skip, take } = (0, pagination_1.parsePagination)(query);
    const where = {};
    if ((0, rbac_1.isAdminRole)(actor.role)) {
        if (query.userId)
            where.userId = String(query.userId);
    }
    else if (query.as === "doctor") {
        const doctor = yield prisma_1.prisma.doctor.findUnique({
            where: { userId: actor.userId },
            select: { id: true },
        });
        if (!doctor)
            throw new ownership_1.HttpError(403, "Doctor profile required");
        where.appointment = { doctorId: doctor.id };
    }
    else {
        where.userId = actor.userId;
    }
    if (query.status) {
        where.status = (0, validation_1.parseEnum)(query.status, Object.values(client_1.PaymentStatus), "status", true);
    }
    const [items, total] = yield Promise.all([
        prisma_1.prisma.payment.findMany({
            where,
            include: {
                appointment: {
                    include: {
                        doctor: {
                            select: { id: true, fullName: true, specialty: true },
                        },
                    },
                },
                user: {
                    select: {
                        userid: true,
                        fullName: true,
                        email: true,
                        phone: true,
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            skip,
            take,
        }),
        prisma_1.prisma.payment.count({ where }),
    ]);
    return { items, meta: (0, pagination_1.pageMeta)(total, page, limit) };
});
exports.listPayments = listPayments;
const getPayment = (id, actor) => __awaiter(void 0, void 0, void 0, function* () {
    const row = yield prisma_1.prisma.payment.findUnique({
        where: { id },
        include: {
            appointment: {
                include: {
                    doctor: {
                        select: { id: true, fullName: true, specialty: true },
                    },
                },
            },
            user: {
                select: {
                    userid: true,
                    fullName: true,
                    email: true,
                    phone: true,
                },
            },
        },
    });
    if (!row)
        throw new ownership_1.HttpError(404, "Payment not found");
    if (!(0, rbac_1.isAdminRole)(actor.role) && row.userId !== actor.userId) {
        throw new ownership_1.HttpError(403, "Forbidden");
    }
    return row;
});
exports.getPayment = getPayment;
const createPayment = (actor, body) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    const userId = (0, rbac_1.isAdminRole)(actor.role) && body.userId
        ? (0, validation_1.requireString)(body.userId, "userId")
        : actor.userId;
    let amount = (0, validation_1.parseNumber)(body.amount, "amount");
    const appointmentId = (_a = (0, validation_1.optionalString)(body.appointmentId)) !== null && _a !== void 0 ? _a : null;
    let currency = (0, validation_1.optionalString)(body.currency) || "USD";
    if (appointmentId) {
        const appt = yield prisma_1.prisma.appointment.findUnique({
            where: { id: appointmentId },
        });
        if (!appt)
            throw new ownership_1.HttpError(404, "Appointment not found");
        if (!(0, rbac_1.isAdminRole)(actor.role) && appt.userId !== actor.userId) {
            throw new ownership_1.HttpError(403, "Forbidden");
        }
        if (amount === undefined || amount === null) {
            amount = appt.consultationFee != null ? Number(appt.consultationFee) : 0;
        }
        currency = (0, validation_1.optionalString)(body.currency) || appt.currency || "USD";
        // Pay existing pending invoice for this appointment instead of duplicating
        const existing = yield prisma_1.prisma.payment.findFirst({
            where: {
                appointmentId,
                userId: appt.userId,
                status: { in: [client_1.PaymentStatus.PENDING, client_1.PaymentStatus.FAILED] },
            },
            orderBy: { createdAt: "desc" },
        });
        if (existing && !(0, rbac_1.isAdminRole)(actor.role)) {
            const updated = yield (0, exports.updatePayment)(existing.id, actor, {
                method: body.method || client_1.PaymentMethod.MOBILE_MONEY,
                provider: body.provider || "ZAAD",
                transactionId: body.transactionId,
            });
            return Object.assign(Object.assign({}, updated), { verificationCode: existing.status === client_1.PaymentStatus.PAID
                    ? undefined
                    : (0, paymentVerify_1.paymentVerificationCode)(existing.id) });
        }
    }
    if (amount === undefined || amount === null) {
        throw new ownership_1.HttpError(400, "amount is required");
    }
    const isFree = Number(amount) <= 0;
    const requestedStatus = (0, validation_1.parseEnum)(body.status, Object.values(client_1.PaymentStatus), "status");
    const status = isFree
        ? client_1.PaymentStatus.PAID
        : (0, rbac_1.isAdminRole)(actor.role)
            ? requestedStatus || client_1.PaymentStatus.PENDING
            : client_1.PaymentStatus.PENDING;
    const payment = yield prisma_1.prisma.payment.create({
        data: {
            userId,
            appointmentId,
            amount: isFree ? 0 : amount,
            currency,
            status,
            method: (_b = (0, validation_1.parseEnum)(body.method, Object.values(client_1.PaymentMethod), "method")) !== null && _b !== void 0 ? _b : (isFree ? client_1.PaymentMethod.OTHER : null),
            transactionId: (_c = (0, validation_1.optionalString)(body.transactionId)) !== null && _c !== void 0 ? _c : null,
            paymentReference: (0, validation_1.optionalString)(body.paymentReference) ||
                (0, paymentVerify_1.paymentReferenceFor)(appointmentId || userId) ||
                (0, codes_1.generatePaymentReference)(),
            externalTransactionId: (_d = (0, validation_1.optionalString)(body.externalTransactionId)) !== null && _d !== void 0 ? _d : null,
            provider: (_e = (0, validation_1.optionalString)(body.provider)) !== null && _e !== void 0 ? _e : (isFree ? "FREE" : null),
            providerResponse: (_f = body.providerResponse) !== null && _f !== void 0 ? _f : undefined,
            paidAt: status === client_1.PaymentStatus.PAID ? new Date() : null,
        },
        include: {
            appointment: true,
            user: {
                select: { userid: true, fullName: true, email: true, phone: true },
            },
        },
    });
    if (appointmentId && status === client_1.PaymentStatus.PAID) {
        yield prisma_1.prisma.appointment.update({
            where: { id: appointmentId },
            data: {
                paymentStatus: client_1.PaymentStatus.PAID,
                paymentRequired: Number(amount) > 0,
            },
        });
        yield (0, notification_service_1.createNotification)({
            userId,
            title: isFree ? "Free visit confirmed" : "✅ Payment successful",
            body: isFree
                ? "Your booking fee is Free ($0) and marked Paid. Your appointment is confirmed."
                : `🏥 DARYEEL\n\nYour payment was successful (${(0, validation_1.optionalString)(body.provider) || "mobile money"}).\nYour appointment is now confirmed.`,
            type: isFree ? "PAYMENT" : "PAYMENT_SUCCESS",
            channel: "IN_APP",
            idempotencyKey: `${appointmentId}_PAYMENT_SUCCESS_IN_APP`,
            data: {
                paymentId: payment.id,
                appointmentId,
                brand: "DARYEEL",
            },
        }).catch(() => undefined);
    }
    else if (appointmentId && status === client_1.PaymentStatus.PENDING) {
        yield (0, notification_service_1.createNotification)({
            userId,
            title: "💳 Payment pending",
            body: "🏥 DARYEEL\n\nYour appointment will be confirmed after payment is completed.",
            type: "PAYMENT_PENDING",
            channel: "IN_APP",
            idempotencyKey: `${appointmentId}_PAYMENT_PENDING_IN_APP`,
            data: { paymentId: payment.id, appointmentId, brand: "DARYEEL" },
        }).catch(() => undefined);
    }
    const bindingId = ((_g = payment.appointment) === null || _g === void 0 ? void 0 : _g.externalAppointmentId) ||
        payment.appointmentId ||
        payment.id;
    const verificationCode = !isFree && status === client_1.PaymentStatus.PENDING
        ? (0, paymentVerify_1.paymentVerificationCode)(bindingId)
        : undefined;
    if (verificationCode) {
        yield (0, notification_service_1.createNotification)({
            userId,
            title: "Payment verification code",
            body: `🏥 DARYEEL\n\nPayment reference: ${payment.paymentReference}\nVerification code: ${verificationCode}\nEnter this code to confirm payment for your booking.`,
            type: "PAYMENT_PENDING",
            channel: "IN_APP",
            idempotencyKey: `${payment.id}_PAY_VERIFY_CODE`,
            data: {
                paymentId: payment.id,
                appointmentId,
                paymentReference: payment.paymentReference,
                brand: "DARYEEL",
            },
        }).catch(() => undefined);
    }
    return Object.assign(Object.assign({}, payment), { verificationCode });
});
exports.createPayment = createPayment;
const updatePayment = (id, actor, body) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    const row = yield (0, exports.getPayment)(id, actor);
    if (!(0, rbac_1.isAdminRole)(actor.role) && row.userId !== actor.userId) {
        throw new ownership_1.HttpError(403, "Forbidden");
    }
    const data = {};
    if (body.status !== undefined) {
        if (!(0, rbac_1.isAdminRole)(actor.role) && String(body.status) === client_1.PaymentStatus.PAID) {
            throw new ownership_1.HttpError(403, "Use the payment verification code to mark a visit as paid");
        }
        const status = (0, validation_1.parseEnum)(body.status, Object.values(client_1.PaymentStatus), "status", true);
        data.status = status;
        if (status === client_1.PaymentStatus.PAID)
            data.paidAt = new Date();
        if (status === client_1.PaymentStatus.FAILED) {
            data.failureCode = (_a = (0, validation_1.optionalString)(body.failureCode)) !== null && _a !== void 0 ? _a : null;
            data.failureReason = (_b = (0, validation_1.optionalString)(body.failureReason)) !== null && _b !== void 0 ? _b : null;
        }
        if (status === client_1.PaymentStatus.REFUNDED ||
            status === client_1.PaymentStatus.PARTIALLY_REFUNDED) {
            data.refundedAt = new Date();
            data.refundedAmount =
                (_c = (0, validation_1.parseNumber)(body.refundedAmount, "refundedAmount")) !== null && _c !== void 0 ? _c : row.amount;
            data.refundReason = (_d = (0, validation_1.optionalString)(body.refundReason)) !== null && _d !== void 0 ? _d : null;
            data.refundReference = (_e = (0, validation_1.optionalString)(body.refundReference)) !== null && _e !== void 0 ? _e : null;
        }
        if (row.appointmentId && status === client_1.PaymentStatus.PAID) {
            yield prisma_1.prisma.appointment.update({
                where: { id: row.appointmentId },
                data: { paymentStatus: client_1.PaymentStatus.PAID },
            });
            yield (0, notification_service_1.createNotification)({
                userId: row.userId,
                title: "✅ Payment successful",
                body: `🏥 DARYEEL\n\nYour visit payment is marked Paid (${(0, validation_1.optionalString)(body.provider) || row.provider || "mobile money"}).\nYour appointment is confirmed.`,
                type: "PAYMENT_SUCCESS",
                channel: "IN_APP",
                idempotencyKey: `${row.appointmentId}_PAYMENT_SUCCESS_IN_APP`,
                data: {
                    paymentId: row.id,
                    appointmentId: row.appointmentId,
                    brand: "DARYEEL",
                },
            }).catch(() => undefined);
        }
        else if (row.appointmentId && status === client_1.PaymentStatus.FAILED) {
            yield (0, notification_service_1.createNotification)({
                userId: row.userId,
                title: "⚠️ Payment unsuccessful",
                body: "🏥 DARYEEL\n\nWe could not complete the payment. Please retry to confirm your appointment.",
                type: "PAYMENT_FAILED",
                channel: "IN_APP",
                idempotencyKey: `${row.appointmentId}_PAYMENT_FAILED_IN_APP`,
                data: { paymentId: row.id, appointmentId: row.appointmentId },
            }).catch(() => undefined);
        }
        else if (row.appointmentId &&
            (status === client_1.PaymentStatus.REFUNDED ||
                status === client_1.PaymentStatus.PARTIALLY_REFUNDED)) {
            yield (0, notification_service_1.createNotification)({
                userId: row.userId,
                title: "💰 Refund processed",
                body: "🏥 DARYEEL\n\nYour payment refund has been initiated successfully.",
                type: "REFUND",
                channel: "IN_APP",
                idempotencyKey: `${row.appointmentId}_REFUND_PROCESSED_IN_APP`,
                data: { paymentId: row.id, appointmentId: row.appointmentId },
            }).catch(() => undefined);
        }
    }
    if (body.method !== undefined) {
        data.method =
            (_f = (0, validation_1.parseEnum)(body.method, Object.values(client_1.PaymentMethod), "method")) !== null && _f !== void 0 ? _f : null;
    }
    if (body.provider !== undefined) {
        data.provider = (_g = (0, validation_1.optionalString)(body.provider)) !== null && _g !== void 0 ? _g : null;
    }
    if (body.transactionId !== undefined) {
        data.transactionId = (_h = (0, validation_1.optionalString)(body.transactionId)) !== null && _h !== void 0 ? _h : null;
    }
    if (body.paidAt !== undefined) {
        data.paidAt = (_j = (0, validation_1.parseDate)(body.paidAt, "paidAt")) !== null && _j !== void 0 ? _j : null;
    }
    return prisma_1.prisma.payment.update({
        where: { id },
        data,
        include: {
            appointment: {
                include: {
                    doctor: {
                        select: { id: true, fullName: true, specialty: true },
                    },
                },
            },
            user: {
                select: { userid: true, fullName: true, email: true, phone: true },
            },
        },
    });
});
exports.updatePayment = updatePayment;
const verifyPaymentCode = (id, actor, body) => __awaiter(void 0, void 0, void 0, function* () {
    const row = yield (0, exports.getPayment)(id, actor);
    if (row.status === client_1.PaymentStatus.PAID) {
        throw new ownership_1.HttpError(409, "This payment is already verified");
    }
    const code = String(body.code || body.verificationCode || "").trim();
    const reference = String(body.paymentReference || body.reference || "").trim();
    if (reference) {
        const expectedRef = row.paymentReference || (0, paymentVerify_1.paymentReferenceFor)(row.appointmentId || row.id);
        if (!(0, paymentVerify_1.codesMatch)(String(expectedRef), reference)) {
            throw new ownership_1.HttpError(400, "Payment reference does not match this booking");
        }
    }
    const bindings = [row.id, row.appointmentId].filter(Boolean);
    if (row.appointmentId) {
        const appt = yield prisma_1.prisma.appointment.findUnique({
            where: { id: row.appointmentId },
            select: { externalAppointmentId: true, id: true },
        });
        if (appt === null || appt === void 0 ? void 0 : appt.externalAppointmentId)
            bindings.push(appt.externalAppointmentId);
        if (appt === null || appt === void 0 ? void 0 : appt.id)
            bindings.push(appt.id);
    }
    const matched = bindings.some((id) => (0, paymentVerify_1.codesMatch)((0, paymentVerify_1.paymentVerificationCode)(id), code));
    if (!matched) {
        throw new ownership_1.HttpError(400, "Invalid payment verification code");
    }
    if (body.appointmentId && row.appointmentId && body.appointmentId !== row.appointmentId) {
        throw new ownership_1.HttpError(400, "This code cannot be used for another booking");
    }
    return (0, exports.updatePayment)(id, Object.assign(Object.assign({}, actor), { role: client_1.Role.ADMIN }), {
        status: client_1.PaymentStatus.PAID,
        method: body.method || row.method || client_1.PaymentMethod.MOBILE_MONEY,
        provider: body.provider || row.provider,
    });
});
exports.verifyPaymentCode = verifyPaymentCode;
