"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const express_session_1 = __importDefault(require("express-session"));
const dotenv_1 = __importDefault(require("dotenv"));
const PassportRouter_1 = __importDefault(require("./helpers/PassportRouter"));
const PassportConfig_1 = __importDefault(require("./config/PassportConfig"));
const SendCode_1 = __importDefault(require("./helpers/SendCode"));
const RefreshTokenRouter_1 = __importDefault(require("./helpers/secure/RefreshTokenRouter"));
const auditMiddleware_1 = require("./helpers/middleware/auditMiddleware");
const csrf_1 = require("./helpers/middleware/csrf");
// Routes
const AuthRouter_1 = __importDefault(require("./Routes/AuthRouter"));
const UserRouter_1 = __importDefault(require("./Routes/UserRouter"));
const SecurityRouter_1 = __importDefault(require("./Routes/SecurityRouter"));
const MedicalProfileRouter_1 = __importDefault(require("./Routes/MedicalProfileRouter"));
const EmergencyContactRouter_1 = __importDefault(require("./Routes/EmergencyContactRouter"));
const EmergencyCardRouter_1 = __importDefault(require("./Routes/EmergencyCardRouter"));
const FamilyMemberRouter_1 = __importDefault(require("./Routes/FamilyMemberRouter"));
const AllergyRouter_1 = __importDefault(require("./Routes/AllergyRouter"));
const ChronicConditionRouter_1 = __importDefault(require("./Routes/ChronicConditionRouter"));
const MedicationRouter_1 = __importDefault(require("./Routes/MedicationRouter"));
const MedicalRecordRouter_1 = __importDefault(require("./Routes/MedicalRecordRouter"));
const MedicalDocumentRouter_1 = __importDefault(require("./Routes/MedicalDocumentRouter"));
const DiagnosisRouter_1 = __importDefault(require("./Routes/DiagnosisRouter"));
const VitalSignRouter_1 = __importDefault(require("./Routes/VitalSignRouter"));
const LabResultRouter_1 = __importDefault(require("./Routes/LabResultRouter"));
const PrescriptionRouter_1 = __importDefault(require("./Routes/PrescriptionRouter"));
const DailyHealthLogRouter_1 = __importDefault(require("./Routes/DailyHealthLogRouter"));
const HealthDeviceRouter_1 = __importDefault(require("./Routes/HealthDeviceRouter"));
const DoctorRouter_1 = __importStar(require("./Routes/DoctorRouter"));
const AppointmentRouter_1 = __importDefault(require("./Routes/AppointmentRouter"));
const ConsultationRouter_1 = __importDefault(require("./Routes/ConsultationRouter"));
const DoctorReviewRouter_1 = __importDefault(require("./Routes/DoctorReviewRouter"));
const PaymentRouter_1 = __importDefault(require("./Routes/PaymentRouter"));
const NotificationRouter_1 = __importDefault(require("./Routes/NotificationRouter"));
const ConsentRouter_1 = __importDefault(require("./Routes/ConsentRouter"));
const AccessRequestRouter_1 = __importDefault(require("./Routes/AccessRequestRouter"));
const AdminRouter_1 = __importDefault(require("./Routes/AdminRouter"));
const AdminCmsRouter_1 = __importDefault(require("./Routes/AdminCmsRouter"));
const CmsRouter_1 = __importDefault(require("./Routes/CmsRouter"));
const HealthcareRouter_1 = __importDefault(require("./Routes/HealthcareRouter"));
const IntegrationRouter_1 = __importDefault(require("./Routes/IntegrationRouter"));
const UploadRouter_1 = __importDefault(require("./Routes/UploadRouter"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const PORT = Number(process.env.PORT || 5000);
const isProd = process.env.NODE_ENV === "production" ||
    Boolean(process.env.VERCEL);
// =========================================================
// SESSION SECRET
// =========================================================
const sessionSecret = process.env.SESSION_SECRET ||
    process.env.JWT_SECRET_TOKEN ||
    process.env.CSRF_SECRET;
if (!sessionSecret) {
    throw new Error("[Daryeel Healthtech] SESSION_SECRET is required");
}
// =========================================================
// ORIGIN HELPERS
// =========================================================
function normalizeOrigin(value) {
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
const isPrivateHost = (hostname) => {
    if (hostname === "localhost")
        return true;
    if (hostname === "127.0.0.1")
        return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
        return true;
    }
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
        return true;
    }
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
        return true;
    }
    return false;
};
// =========================================================
// VERCEL PREVIEW ALLOWLIST
// =========================================================
const isAllowedVercelPreview = (hostname) => {
    const normalized = hostname.toLowerCase();
    return (normalized === "daryeelhelthtech.vercel.app" ||
        normalized === "daryeel-healthtech.vercel.app" ||
        normalized === "daryeel-healthtech-gamma.vercel.app" ||
        normalized === "daryeel-saas-healthtech-six.vercel.app" ||
        normalized.endsWith(".daryeelhelthtech.vercel.app") ||
        normalized.endsWith(".daryeel-healthtech.vercel.app") ||
        normalized.endsWith(".daryeel-healthtech-gamma.vercel.app") ||
        normalized.endsWith(".daryeel-saas-healthtech-six.vercel.app") ||
        /^daryeelhelthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized) ||
        /^daryeel-healthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized) ||
        /^daryeel-saas-healthtech(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized));
};
// =========================================================
// CORS VALIDATION
// =========================================================
const isAllowedOrigin = (origin) => {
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
    }
    catch (_a) {
        return false;
    }
};
// =========================================================
// HELMET
// =========================================================
app.use((0, helmet_1.default)({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
}));
// =========================================================
// CORS
// =========================================================
app.use((0, cors_1.default)({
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
}));
// =========================================================
// RATE LIMIT
// =========================================================
const healthcareLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        isSuccess: false,
        message: "Too many healthcare requests. Please try again shortly.",
        code: "RATE_LIMITED",
    },
});
// =========================================================
// BODY PARSERS
// =========================================================
app.use(express_1.default.json({
    limit: "100mb",
}));
app.use(express_1.default.urlencoded({
    limit: "100mb",
    extended: true,
}));
// =========================================================
// SESSION
// =========================================================
app.set("trust proxy", 1);
app.use((0, express_session_1.default)({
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
}));
// =========================================================
// PASSPORT
// =========================================================
app.use(PassportConfig_1.default.initialize());
app.use(PassportConfig_1.default.session());
// =========================================================
// CSRF
// =========================================================
app.use("/api/v1", csrf_1.csrfProtection);
// =========================================================
// AUDIT
// =========================================================
app.use("/api/v1", auditMiddleware_1.auditMiddleware);
// =========================================================
// CSRF TOKEN ENDPOINT Yes
// =========================================================
app.get("/api/v1/csrf", (req, res) => {
    try {
        const csrfToken = (0, csrf_1.currentOrNewCsrf)(req, res);
        res.status(200).json({
            isSuccess: true,
            result: {
                csrfToken,
            },
        });
    }
    catch (error) {
        console.error("[CSRF] Failed to issue token:", error);
        res.status(500).json({
            isSuccess: false,
            message: "Could not issue CSRF token",
        });
    }
});
// =========================================================
// AUTH
// =========================================================
app.use("/api/v1/auth", AuthRouter_1.default);
app.use("/api/v1/auth", PassportRouter_1.default);
app.use("/api/v1/auth/email", SendCode_1.default);
app.use("/api/v1/refresh", RefreshTokenRouter_1.default);
// =========================================================
// CORE
// =========================================================
app.use("/api/v1/users", UserRouter_1.default);
app.use("/api/v1/user", UserRouter_1.default);
app.use("/api/v1/uploads", UploadRouter_1.default);
app.use("/api/v1/security", SecurityRouter_1.default);
app.use("/api/v1/medical-profile", MedicalProfileRouter_1.default);
app.use("/api/v1/emergency-contacts", EmergencyContactRouter_1.default);
app.use("/api/v1/emergency-card", EmergencyCardRouter_1.default);
app.use("/api/v1/family-members", FamilyMemberRouter_1.default);
app.use("/api/v1/allergies", AllergyRouter_1.default);
app.use("/api/v1/chronic-conditions", ChronicConditionRouter_1.default);
app.use("/api/v1/medications", MedicationRouter_1.default);
app.use("/api/v1/medical-records", MedicalRecordRouter_1.default);
app.use("/api/v1/medical-documents", MedicalDocumentRouter_1.default);
app.use("/api/v1/diagnoses", DiagnosisRouter_1.default);
app.use("/api/v1/vital-signs", VitalSignRouter_1.default);
app.use("/api/v1/lab-results", LabResultRouter_1.default);
app.use("/api/v1/prescriptions", PrescriptionRouter_1.default);
app.use("/api/v1/daily-health-logs", DailyHealthLogRouter_1.default);
app.use("/api/v1/health-devices", HealthDeviceRouter_1.default);
// =========================================================
// CARE DELIVERY
// =========================================================
app.use("/api/v1/doctors", DoctorRouter_1.default);
app.use("/api/v1/doctor", DoctorRouter_1.doctorSelfRouter);
app.use("/api/v1/appointments", AppointmentRouter_1.default);
app.use("/api/v1/consultations", ConsultationRouter_1.default);
app.use("/api/v1/doctor-reviews", DoctorReviewRouter_1.default);
app.use("/api/v1/payments", PaymentRouter_1.default);
app.use("/api/v1/notifications", NotificationRouter_1.default);
app.use("/api/v1/consents", ConsentRouter_1.default);
app.use("/api/v1/access-requests", AccessRequestRouter_1.default);
// =========================================================
// HEALTHCARE ↔ SAAS
// =========================================================
app.use("/api/v1/healthcare", healthcareLimiter, HealthcareRouter_1.default);
app.use("/api/v1/integrations", healthcareLimiter, IntegrationRouter_1.default);
// =========================================================
// ADMIN
// =========================================================
app.use("/api/v1/cms", CmsRouter_1.default);
app.use("/api/v1/admin", AdminRouter_1.default);
app.use("/api/v1/admin/cms", AdminCmsRouter_1.default);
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
app.use((err, _req, res, _next) => {
    console.error("[API Error]", (err === null || err === void 0 ? void 0 : err.message) || err);
    const status = (err === null || err === void 0 ? void 0 : err.status) ||
        (err === null || err === void 0 ? void 0 : err.statusCode) ||
        500;
    if (res.headersSent) {
        return;
    }
    res.status(status).json({
        isSuccess: false,
        message: isProd
            ? "Internal server error"
            : (err === null || err === void 0 ? void 0 : err.message) ||
                "Internal server error",
        status,
    });
});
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
exports.default = app;
if (!process.env.VERCEL) {
    const server = app.listen(PORT, () => {
        console.log(`🚀 Daryeel Healthtech API running on PORT ${PORT}`);
    });
    const shutdown = (signal) => __awaiter(void 0, void 0, void 0, function* () {
        console.log(`${signal} received — closing server & Prisma…`);
        server.close(() => __awaiter(void 0, void 0, void 0, function* () {
            try {
                const { disconnectPrisma, } = yield Promise.resolve().then(() => __importStar(require("./lib/prisma")));
                yield disconnectPrisma();
            }
            catch (_a) {
                // Ignore shutdown errors
            }
            process.exit(0);
        }));
        setTimeout(() => process.exit(1), 10000).unref();
    });
    process.once("SIGINT", () => void shutdown("SIGINT"));
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
}
