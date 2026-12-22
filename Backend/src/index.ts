import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import session from "express-session";
import dotenv from "dotenv";
import googleAuth from "./helpers/PassportRouter";
import passport from "./config/PassportConfig";
import email from "./helpers/SendCode";
import refreshTokenRouter from "./helpers/secure/RefreshTokenRouter";
import { auditMiddleware } from "./helpers/middleware/auditMiddleware";

import {
  createSignedCsrfToken,
  csrfProtection,
  currentOrNewCsrf,
} from "./helpers/middleware/csrf";

// Routes
import authRouter from "./Routes/AuthRouter";
import userRouter from "./Routes/UserRouter";
import securityRouter from "./Routes/SecurityRouter";
import medicalProfileRouter from "./Routes/MedicalProfileRouter";
import emergencyContactRouter from "./Routes/EmergencyContactRouter";
import emergencyCardRouter from "./Routes/EmergencyCardRouter";
import familyMemberRouter from "./Routes/FamilyMemberRouter";
import allergyRouter from "./Routes/AllergyRouter";
import chronicConditionRouter from "./Routes/ChronicConditionRouter";
import medicationRouter from "./Routes/MedicationRouter";
import medicalRecordRouter from "./Routes/MedicalRecordRouter";
import medicalDocumentRouter from "./Routes/MedicalDocumentRouter";
import diagnosisRouter from "./Routes/DiagnosisRouter";
import vitalSignRouter from "./Routes/VitalSignRouter";
import labResultRouter from "./Routes/LabResultRouter";
import prescriptionRouter from "./Routes/PrescriptionRouter";
import dailyHealthLogRouter from "./Routes/DailyHealthLogRouter";
import healthDeviceRouter from "./Routes/HealthDeviceRouter";
import publicDoctorRouter, {
  doctorSelfRouter,
} from "./Routes/DoctorRouter";
import appointmentRouter from "./Routes/AppointmentRouter";
import consultationRouter from "./Routes/ConsultationRouter";
import doctorReviewRouter from "./Routes/DoctorReviewRouter";
import paymentRouter from "./Routes/PaymentRouter";
import notificationRouter from "./Routes/NotificationRouter";
import consentRouter from "./Routes/ConsentRouter";
import accessRequestRouter from "./Routes/AccessRequestRouter";
import adminRouter from "./Routes/AdminRouter";
import adminCmsRouter from "./Routes/AdminCmsRouter";
import cmsRouter from "./Routes/CmsRouter";
import healthcareRouter from "./Routes/HealthcareRouter";
import integrationRouter from "./Routes/IntegrationRouter";
import uploadRouter from "./Routes/UploadRouter";

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT || 5000);

const isProd =
  process.env.NODE_ENV === "production" ||
  Boolean(process.env.VERCEL);


// =========================================================
// SESSION SECRET
// =========================================================

const sessionSecret =
  process.env.SESSION_SECRET ||
  process.env.JWT_SECRET_TOKEN ||
  process.env.CSRF_SECRET;

if (!sessionSecret) {
  throw new Error(
    "[Daryeel Healthtech] SESSION_SECRET is required"
  );
}


// =========================================================
// ORIGIN HELPERS
// =========================================================

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/$/, "");
}


// =========================================================
// ALLOWED ORIGINS
// =========================================================

const allowedOrigins = [
  // Local development
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:8081",
  "http://localhost:8082",

  // Production
  "https://daryeelhelthtech-coral.vercel.app",
  "https://caredaryeelhealth.vercel.app",
  "https://daryeelhealth.vercel.app",

  // Main frontend
  "https://daryeelhelthtech.vercel.app",

  // Environment
  process.env.FRONTEND_URL,

  // Additional origins
  ...(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]
  .filter(Boolean)
  .map((origin) => normalizeOrigin(String(origin)));


// =========================================================
// PRIVATE HOSTS
// =========================================================

const isPrivateHost = (hostname: string): boolean => {
  if (hostname === "localhost") return true;

  if (hostname === "127.0.0.1") return true;

  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
    return true;
  }

  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
    return true;
  }

  if (
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(
      hostname
    )
  ) {
    return true;
  }

  return false;
};


// =========================================================
// VERCEL PREVIEW ALLOWLIST
// =========================================================

const isAllowedVercelPreview = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase();

  return (
    normalized === "daryeelhelthtech.vercel.app" ||
    normalized === "daryeel-healthtech.vercel.app" ||
    normalized === "daryeel-healthtech-gamma.vercel.app" ||
    normalized === "daryeel-saas-healthtech-six.vercel.app" ||

    normalized.endsWith(
      ".daryeelhelthtech.vercel.app"
    ) ||

    normalized.endsWith(
      ".daryeel-healthtech.vercel.app"
    ) ||

    normalized.endsWith(
      ".daryeel-healthtech-gamma.vercel.app"
    ) ||

    normalized.endsWith(
      ".daryeel-saas-healthtech-six.vercel.app"
    ) ||

    /^daryeelhelthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
      normalized
    ) ||

    /^daryeel-healthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
      normalized
    ) ||

    /^daryeel-saas-healthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(
      normalized
    )
  );
};


// =========================================================
// CORS VALIDATION
// =========================================================

const isAllowedOrigin = (
  origin?: string | null
): boolean => {
  // Mobile apps / server-to-server requests may have no Origin.
  if (!origin) {
    return true;
  }

  try {
    const normalized = normalizeOrigin(origin);

    // Exact allowlist
    if (allowedOrigins.includes(normalized)) {
      return true;
    }

    const url = new URL(normalized);

    // Local/private development
    if (isPrivateHost(url.hostname)) {
      return true;
    }

    // Vercel previews
    if (isAllowedVercelPreview(url.hostname)) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
};


// =========================================================
// HELMET
// =========================================================

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);


// =========================================================
// CORS
// =========================================================

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }

      console.warn("[CORS] blocked origin:", origin);

      callback(new Error("Not allowed by CORS"));
    },

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
      "X-Refresh-Token",
      "X-Requested-With",
      "Idempotency-Key",
      "X-Correlation-Id",
    ],

    exposedHeaders: [
      "X-Correlation-Id",
    ],

    optionsSuccessStatus: 204,
  })
);


// =========================================================
// RATE LIMIT
// =========================================================

const healthcareLimiter = rateLimit({
  windowMs: 60_000,

  max: 120,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    isSuccess: false,
    message:
      "Too many healthcare requests. Please try again shortly.",
    code: "RATE_LIMITED",
  },
});


// =========================================================
// BODY PARSERS
// =========================================================

app.use(
  express.json({
    limit: "100mb",
  })
);

app.use(
  express.urlencoded({
    limit: "100mb",
    extended: true,
  })
);


// =========================================================
// SESSION
// =========================================================

app.set("trust proxy", 1);

app.use(
  session({
    secret: sessionSecret,

    resave: false,

    saveUninitialized: false,

    proxy: true,

    cookie: {
      secure: isProd,

      sameSite: isProd ? "none" : "lax",

      httpOnly: true,

      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);


// =========================================================
// PASSPORT
// =========================================================

app.use(passport.initialize());

app.use(passport.session());


// =========================================================
// CSRF
// =========================================================

app.use("/api/v1", csrfProtection);


// =========================================================
// AUDIT
// =========================================================

app.use("/api/v1", auditMiddleware);


// =========================================================
// CSRF TOKEN ENDPOINT Yes
// =========================================================

app.get("/api/v1/csrf", (req, res) => {
  try {
    const csrfToken = currentOrNewCsrf(req, res);

    res.status(200).json({
      isSuccess: true,

      result: {
        csrfToken,
      },
    });
  } catch (error) {
    console.error(
      "[CSRF] Failed to issue token:",
      error
    );

    res.status(500).json({
      isSuccess: false,
      message: "Could not issue CSRF token",
    });
  }
});


// =========================================================
// AUTH
// =========================================================

app.use("/api/v1/auth", authRouter);

app.use("/api/v1/auth", googleAuth);

app.use("/api/v1/auth/email", email);

app.use("/api/v1/refresh", refreshTokenRouter);


// =========================================================
// CORE
// =========================================================

app.use("/api/v1/users", userRouter);

app.use("/api/v1/user", userRouter);

app.use("/api/v1/uploads", uploadRouter);

app.use("/api/v1/security", securityRouter);

app.use(
  "/api/v1/medical-profile",
  medicalProfileRouter
);

app.use(
  "/api/v1/emergency-contacts",
  emergencyContactRouter
);

app.use(
  "/api/v1/emergency-card",
  emergencyCardRouter
);

app.use(
  "/api/v1/family-members",
  familyMemberRouter
);

app.use(
  "/api/v1/allergies",
  allergyRouter
);

app.use(
  "/api/v1/chronic-conditions",
  chronicConditionRouter
);

app.use(
  "/api/v1/medications",
  medicationRouter
);

app.use(
  "/api/v1/medical-records",
  medicalRecordRouter
);

app.use(
  "/api/v1/medical-documents",
  medicalDocumentRouter
);

app.use(
  "/api/v1/diagnoses",
  diagnosisRouter
);

app.use(
  "/api/v1/vital-signs",
  vitalSignRouter
);

app.use(
  "/api/v1/lab-results",
  labResultRouter
);

app.use(
  "/api/v1/prescriptions",
  prescriptionRouter
);

app.use(
  "/api/v1/daily-health-logs",
  dailyHealthLogRouter
);

app.use(
  "/api/v1/health-devices",
  healthDeviceRouter
);


// =========================================================
// CARE DELIVERY
// =========================================================

app.use(
  "/api/v1/doctors",
  publicDoctorRouter
);

app.use(
  "/api/v1/doctor",
  doctorSelfRouter
);

app.use(
  "/api/v1/appointments",
  appointmentRouter
);

app.use(
  "/api/v1/consultations",
  consultationRouter
);

app.use(
  "/api/v1/doctor-reviews",
  doctorReviewRouter
);

app.use(
  "/api/v1/payments",
  paymentRouter
);

app.use(
  "/api/v1/notifications",
  notificationRouter
);

app.use(
  "/api/v1/consents",
  consentRouter
);

app.use(
  "/api/v1/access-requests",
  accessRequestRouter
);


// =========================================================
// HEALTHCARE ↔ SAAS
// =========================================================

app.use(
  "/api/v1/healthcare",
  healthcareLimiter,
  healthcareRouter
);

app.use(
  "/api/v1/integrations",
  healthcareLimiter,
  integrationRouter
);


// =========================================================
// ADMIN
// =========================================================

app.use(
  "/api/v1/cms",
  cmsRouter
);

app.use(
  "/api/v1/admin",
  adminRouter
);

app.use(
  "/api/v1/admin/cms",
  adminCmsRouter
);


// =========================================================
// ROOT
// =========================================================

app.get("/", (_req, res) => {
  res.send("Daryeel Healthtech API");
});


// =========================================================
// HEALTH CHECK
// =========================================================

app.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "daryeel-healthtech-api",
  });
});


// =========================================================
// ERROR HANDLER
// =========================================================

app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(
      "[API Error]",
      err?.message || err
    );

    const status =
      err?.status ||
      err?.statusCode ||
      500;

    if (res.headersSent) {
      return;
    }

    res.status(status).json({
      isSuccess: false,

      message: isProd
        ? "Internal server error"
        : err?.message ||
          "Internal server error",

      status,
    });
  }
);


// =========================================================
// 404
// =========================================================

app.all("/{*splat}", (_req, res) => {
  res.status(404).json({
    message: "API Not Found",
    status: 404,
  });
});


// =========================================================
// LOCAL SERVER
// =========================================================

export default app;

if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(
      `🚀 Daryeel Healthtech API running on PORT ${PORT}`
    );
  });

  const shutdown = async (
    signal: string
  ) => {
    console.log(
      `${signal} received — closing server & Prisma…`
    );

    server.close(async () => {
      try {
        const {
          disconnectPrisma,
        } = await import(
          "./lib/prisma"
        );

        await disconnectPrisma();
      } catch {
        // Ignore shutdown errors
      }

      process.exit(0);
    });

    setTimeout(
      () => process.exit(1),
      10_000
    ).unref();
  };

  process.once(
    "SIGINT",
    () => void shutdown("SIGINT")
  );

  process.once(
    "SIGTERM",
    () => void shutdown("SIGTERM")
  );
}