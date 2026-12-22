import { PaymentMethod, PaymentStatus, Prisma, Role } from "@prisma/client";
import { isAdminRole } from "../helpers/middleware/rbac";
import { prisma } from "../lib/prisma";
import { createNotification } from "./notification.service";
import { generatePaymentReference } from "../utils/codes";
import { HttpError } from "../utils/ownership";
import {
  codesMatch,
  paymentReferenceFor,
  paymentVerificationCode,
} from "../utils/paymentVerify";
import { pageMeta, parsePagination } from "../utils/pagination";
import {
  optionalString,
  parseDate,
  parseEnum,
  parseNumber,
  requireString,
} from "../utils/validation";

export const listPayments = async (
  actor: { userId: string; role: Role },
  query: Record<string, unknown>
) => {
  const { page, limit, skip, take } = parsePagination(query);
  const where: Prisma.PaymentWhereInput = {};

  if (isAdminRole(actor.role)) {
    if (query.userId) where.userId = String(query.userId);
  } else if (query.as === "doctor") {
    const doctor = await prisma.doctor.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!doctor) throw new HttpError(403, "Doctor profile required");
    where.appointment = { doctorId: doctor.id };
  } else {
    where.userId = actor.userId;
  }

  if (query.status) {
    where.status = parseEnum(
      query.status,
      Object.values(PaymentStatus),
      "status",
      true
    );
  }

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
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
    prisma.payment.count({ where }),
  ]);

  return { items, meta: pageMeta(total, page, limit) };
};

export const getPayment = async (
  id: string,
  actor: { userId: string; role: Role }
) => {
  const row = await prisma.payment.findUnique({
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
  if (!row) throw new HttpError(404, "Payment not found");
  if (!isAdminRole(actor.role) && row.userId !== actor.userId) {
    throw new HttpError(403, "Forbidden");
  }
  return row;
};

export const createPayment = async (
  actor: { userId: string; role: Role },
  body: Record<string, unknown>
) => {
  const userId =
    isAdminRole(actor.role) && body.userId
      ? requireString(body.userId, "userId")
      : actor.userId;

  let amount = parseNumber(body.amount, "amount");
  const appointmentId = optionalString(body.appointmentId) ?? null;
  let currency = optionalString(body.currency) || "USD";

  if (appointmentId) {
    const appt = await prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appt) throw new HttpError(404, "Appointment not found");
    if (!isAdminRole(actor.role) && appt.userId !== actor.userId) {
      throw new HttpError(403, "Forbidden");
    }
    if (amount === undefined || amount === null) {
      amount = appt.consultationFee != null ? Number(appt.consultationFee) : 0;
    }
    currency = optionalString(body.currency) || appt.currency || "USD";

    // Pay existing pending invoice for this appointment instead of duplicating
    const existing = await prisma.payment.findFirst({
      where: {
        appointmentId,
        userId: appt.userId,
        status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (existing && !isAdminRole(actor.role)) {
      const updated = await updatePayment(existing.id, actor, {
        method: body.method || PaymentMethod.MOBILE_MONEY,
        provider: body.provider || "ZAAD",
        transactionId: body.transactionId,
      });
      return {
        ...updated,
        verificationCode:
          existing.status === PaymentStatus.PAID
            ? undefined
            : paymentVerificationCode(existing.id),
      };
    }
  }

  if (amount === undefined || amount === null) {
    throw new HttpError(400, "amount is required");
  }

  const isFree = Number(amount) <= 0;
  const requestedStatus = parseEnum(
    body.status,
    Object.values(PaymentStatus),
    "status"
  );
  const status = isFree
    ? PaymentStatus.PAID
    : isAdminRole(actor.role)
      ? requestedStatus || PaymentStatus.PENDING
      : PaymentStatus.PENDING;

  const payment = await prisma.payment.create({
    data: {
      userId,
      appointmentId,
      amount: isFree ? 0 : amount,
      currency,
      status,
      method:
        parseEnum(body.method, Object.values(PaymentMethod), "method") ??
        (isFree ? PaymentMethod.OTHER : null),
      transactionId: optionalString(body.transactionId) ?? null,
      paymentReference:
        optionalString(body.paymentReference) ||
        paymentReferenceFor(appointmentId || userId) ||
        generatePaymentReference(),
      externalTransactionId:
        optionalString(body.externalTransactionId) ?? null,
      provider: optionalString(body.provider) ?? (isFree ? "FREE" : null),
      providerResponse: (body.providerResponse as Prisma.InputJsonValue) ?? undefined,
      paidAt: status === PaymentStatus.PAID ? new Date() : null,
    },
    include: {
      appointment: true,
      user: {
        select: { userid: true, fullName: true, email: true, phone: true },
      },
    },
  });

  if (appointmentId && status === PaymentStatus.PAID) {
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        paymentStatus: PaymentStatus.PAID,
        paymentRequired: Number(amount) > 0,
      },
    });
    await createNotification({
      userId,
      title: isFree ? "Free visit confirmed" : "✅ Payment successful",
      body: isFree
        ? "Your booking fee is Free ($0) and marked Paid. Your appointment is confirmed."
        : `🏥 DARYEEL\n\nYour payment was successful (${optionalString(body.provider) || "mobile money"}).\nYour appointment is now confirmed.`,
      type: isFree ? "PAYMENT" : "PAYMENT_SUCCESS",
      channel: "IN_APP",
      idempotencyKey: `${appointmentId}_PAYMENT_SUCCESS_IN_APP`,
      data: {
        paymentId: payment.id,
        appointmentId,
        brand: "DARYEEL",
      },
    }).catch(() => undefined);
  } else if (appointmentId && status === PaymentStatus.PENDING) {
    await createNotification({
      userId,
      title: "💳 Payment pending",
      body: "🏥 DARYEEL\n\nYour appointment will be confirmed after payment is completed.",
      type: "PAYMENT_PENDING",
      channel: "IN_APP",
      idempotencyKey: `${appointmentId}_PAYMENT_PENDING_IN_APP`,
      data: { paymentId: payment.id, appointmentId, brand: "DARYEEL" },
    }).catch(() => undefined);
  }

  const bindingId =
    payment.appointment?.externalAppointmentId ||
    payment.appointmentId ||
    payment.id;
  const verificationCode =
    !isFree && status === PaymentStatus.PENDING
      ? paymentVerificationCode(bindingId)
      : undefined;

  if (verificationCode) {
    await createNotification({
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

  return { ...payment, verificationCode };
};

export const updatePayment = async (
  id: string,
  actor: { userId: string; role: Role },
  body: Record<string, unknown>
) => {
  const row = await getPayment(id, actor);
  if (!isAdminRole(actor.role) && row.userId !== actor.userId) {
    throw new HttpError(403, "Forbidden");
  }

  const data: Prisma.PaymentUpdateInput = {};
  if (body.status !== undefined) {
    if (!isAdminRole(actor.role) && String(body.status) === PaymentStatus.PAID) {
      throw new HttpError(
        403,
        "Use the payment verification code to mark a visit as paid"
      );
    }
    const status = parseEnum(
      body.status,
      Object.values(PaymentStatus),
      "status",
      true
    )!;
    data.status = status;
    if (status === PaymentStatus.PAID) data.paidAt = new Date();
    if (status === PaymentStatus.FAILED) {
      data.failureCode = optionalString(body.failureCode) ?? null;
      data.failureReason = optionalString(body.failureReason) ?? null;
    }
    if (
      status === PaymentStatus.REFUNDED ||
      status === PaymentStatus.PARTIALLY_REFUNDED
    ) {
      data.refundedAt = new Date();
      data.refundedAmount =
        parseNumber(body.refundedAmount, "refundedAmount") ?? row.amount;
      data.refundReason = optionalString(body.refundReason) ?? null;
      data.refundReference = optionalString(body.refundReference) ?? null;
    }

    if (row.appointmentId && status === PaymentStatus.PAID) {
      await prisma.appointment.update({
        where: { id: row.appointmentId },
        data: { paymentStatus: PaymentStatus.PAID },
      });
      await createNotification({
        userId: row.userId,
        title: "✅ Payment successful",
        body: `🏥 DARYEEL\n\nYour visit payment is marked Paid (${optionalString(body.provider) || row.provider || "mobile money"}).\nYour appointment is confirmed.`,
        type: "PAYMENT_SUCCESS",
        channel: "IN_APP",
        idempotencyKey: `${row.appointmentId}_PAYMENT_SUCCESS_IN_APP`,
        data: {
          paymentId: row.id,
          appointmentId: row.appointmentId,
          brand: "DARYEEL",
        },
      }).catch(() => undefined);
    } else if (row.appointmentId && status === PaymentStatus.FAILED) {
      await createNotification({
        userId: row.userId,
        title: "⚠️ Payment unsuccessful",
        body: "🏥 DARYEEL\n\nWe could not complete the payment. Please retry to confirm your appointment.",
        type: "PAYMENT_FAILED",
        channel: "IN_APP",
        idempotencyKey: `${row.appointmentId}_PAYMENT_FAILED_IN_APP`,
        data: { paymentId: row.id, appointmentId: row.appointmentId },
      }).catch(() => undefined);
    } else if (
      row.appointmentId &&
      (status === PaymentStatus.REFUNDED ||
        status === PaymentStatus.PARTIALLY_REFUNDED)
    ) {
      await createNotification({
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
      parseEnum(body.method, Object.values(PaymentMethod), "method") ?? null;
  }
  if (body.provider !== undefined) {
    data.provider = optionalString(body.provider) ?? null;
  }
  if (body.transactionId !== undefined) {
    data.transactionId = optionalString(body.transactionId) ?? null;
  }
  if (body.paidAt !== undefined) {
    data.paidAt = parseDate(body.paidAt, "paidAt") ?? null;
  }

  return prisma.payment.update({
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
};

export const verifyPaymentCode = async (
  id: string,
  actor: { userId: string; role: Role },
  body: Record<string, unknown>
) => {
  const row = await getPayment(id, actor);
  if (row.status === PaymentStatus.PAID) {
    throw new HttpError(409, "This payment is already verified");
  }

  const code = String(body.code || body.verificationCode || "").trim();
  const reference = String(
    body.paymentReference || body.reference || ""
  ).trim();

  if (reference) {
    const expectedRef =
      row.paymentReference || paymentReferenceFor(row.appointmentId || row.id);
    if (!codesMatch(String(expectedRef), reference)) {
      throw new HttpError(400, "Payment reference does not match this booking");
    }
  }

  const bindings = [row.id, row.appointmentId].filter(Boolean) as string[];
  if (row.appointmentId) {
    const appt = await prisma.appointment.findUnique({
      where: { id: row.appointmentId },
      select: { externalAppointmentId: true, id: true },
    });
    if (appt?.externalAppointmentId) bindings.push(appt.externalAppointmentId);
    if (appt?.id) bindings.push(appt.id);
  }
  const matched = bindings.some((id) =>
    codesMatch(paymentVerificationCode(id), code)
  );
  if (!matched) {
    throw new HttpError(400, "Invalid payment verification code");
  }

  if (body.appointmentId && row.appointmentId && body.appointmentId !== row.appointmentId) {
    throw new HttpError(400, "This code cannot be used for another booking");
  }

  return updatePayment(id, { ...actor, role: Role.ADMIN }, {
    status: PaymentStatus.PAID,
    method: body.method || row.method || PaymentMethod.MOBILE_MONEY,
    provider: body.provider || row.provider,
  });
};
