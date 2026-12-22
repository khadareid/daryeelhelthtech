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
exports.createOwnedRouter = void 0;
const express_1 = require("express");
const VerifyToken_1 = require("../helpers/middleware/VerifyToken");
const rbac_1 = require("../helpers/middleware/rbac");
const ownedCrud_service_1 = require("../services/ownedCrud.service");
const asyncHandler_1 = require("./asyncHandler");
const errors_1 = require("./errors");
const ownership_1 = require("./ownership");
const response_1 = require("./response");
const createOwnedRouter = (delegate, options = {}) => {
    const router = (0, express_1.Router)();
    router.use(VerifyToken_1.decodeToken);
    const policy = options.writePolicy || "owner";
    const canMutateClinical = (req, rowUserId) => __awaiter(void 0, void 0, void 0, function* () {
        const actor = yield (0, ownership_1.assertClinicalWriter)(req);
        if (actor.isAdmin)
            return actor;
        if (rowUserId && rowUserId !== actor.user.userId) {
            yield (0, ownership_1.assertDoctorCanAccessPatient)(actor.doctorId, rowUserId);
        }
        return actor;
    });
    router.get("/", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b;
        try {
            const user = (0, ownership_1.requireUser)(req);
            let scopeUserId = user.userId;
            if ((0, rbac_1.isAdminRole)(user.role)) {
                scopeUserId =
                    typeof req.query.userId === "string" ? req.query.userId : undefined;
            }
            else if (typeof req.query.userId === "string" && req.query.userId) {
                const doctorId = yield (0, ownership_1.getActorDoctorId)(user.userId);
                if (!doctorId)
                    throw new ownership_1.HttpError(403, "Forbidden");
                yield (0, ownership_1.assertDoctorCanAccessPatient)(doctorId, req.query.userId);
                scopeUserId = req.query.userId;
            }
            const result = yield (0, ownedCrud_service_1.listOwned)(delegate, scopeUserId, req.query, (_b = (_a = options.listExtraWhere) === null || _a === void 0 ? void 0 : _a.call(options, req.query)) !== null && _b !== void 0 ? _b : {});
            (0, response_1.ok)(res, result);
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    router.get("/:id", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            const user = (0, ownership_1.requireUser)(req);
            const row = yield (0, ownedCrud_service_1.getOwned)(delegate, req.params.id, {
                userId: user.userId,
                isAdmin: true,
            });
            if ((0, rbac_1.isAdminRole)(user.role) || row.userId === user.userId) {
                (0, response_1.ok)(res, row);
                return;
            }
            const doctorId = yield (0, ownership_1.getActorDoctorId)(user.userId);
            if (!doctorId)
                throw new ownership_1.HttpError(403, "Forbidden");
            yield (0, ownership_1.assertDoctorCanAccessPatient)(doctorId, row.userId);
            (0, response_1.ok)(res, row);
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    router.post("/", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c;
        try {
            const user = (0, ownership_1.requireUser)(req);
            let userId = (0, ownership_1.resolveTargetUserId)(req, typeof ((_a = req.body) === null || _a === void 0 ? void 0 : _a.userId) === "string" ? req.body.userId : undefined);
            if (policy === "clinical") {
                const actor = yield (0, ownership_1.assertClinicalWriter)(req);
                const patientId = typeof ((_b = req.body) === null || _b === void 0 ? void 0 : _b.userId) === "string" ? req.body.userId : undefined;
                if (!patientId) {
                    throw new ownership_1.HttpError(400, "userId (patient) is required");
                }
                if (!actor.isAdmin) {
                    yield (0, ownership_1.assertDoctorCanAccessPatient)(actor.doctorId, patientId);
                }
                userId = patientId;
            }
            else if (policy === "ownerOrClinical") {
                const requested = typeof ((_c = req.body) === null || _c === void 0 ? void 0 : _c.userId) === "string" ? req.body.userId : undefined;
                if (requested && requested !== user.userId) {
                    const actor = yield (0, ownership_1.assertClinicalWriter)(req);
                    if (!actor.isAdmin) {
                        yield (0, ownership_1.assertDoctorCanAccessPatient)(actor.doctorId, requested);
                    }
                    userId = requested;
                }
                else {
                    userId = user.userId;
                }
            }
            const data = options.sanitizeCreate
                ? options.sanitizeCreate(req.body || {})
                : Object.assign({}, (req.body || {}));
            delete data.userId;
            delete data.id;
            if (policy === "patientDocument") {
                data.isVerified = false;
            }
            const row = yield (0, ownedCrud_service_1.createOwned)(delegate, userId, data);
            (0, response_1.created)(res, row);
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    const mutate = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
        const user = (0, ownership_1.requireUser)(req);
        const existing = yield (0, ownedCrud_service_1.getOwned)(delegate, req.params.id, {
            userId: user.userId,
            isAdmin: true,
        });
        if (policy === "clinical") {
            yield canMutateClinical(req, existing.userId);
        }
        else if (policy === "patientDocument") {
            const doctorId = yield (0, ownership_1.getActorDoctorId)(user.userId);
            const isOwner = existing.userId === user.userId;
            if (!(0, rbac_1.isAdminRole)(user.role) && !doctorId && !isOwner) {
                throw new ownership_1.HttpError(403, "Forbidden");
            }
            if (isOwner && !(0, rbac_1.isAdminRole)(user.role) && !doctorId && existing.isVerified) {
                throw new ownership_1.HttpError(403, "Official hospital records cannot be edited by patients");
            }
        }
        else if (!(0, rbac_1.isAdminRole)(user.role) && existing.userId !== user.userId) {
            throw new ownership_1.HttpError(403, "Forbidden");
        }
        const data = options.sanitizeUpdate
            ? options.sanitizeUpdate(req.body || {})
            : Object.assign({}, (req.body || {}));
        delete data.userId;
        delete data.id;
        if (policy === "patientDocument" && !(0, rbac_1.isAdminRole)(user.role)) {
            const doctorId = yield (0, ownership_1.getActorDoctorId)(user.userId);
            if (!doctorId) {
                delete data.isVerified;
            }
        }
        const updated = yield delegate.update({
            where: { id: req.params.id },
            data,
        });
        (0, response_1.ok)(res, updated, "Updated");
    });
    router.put("/:id", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield mutate(req, res);
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    router.patch("/:id", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield mutate(req, res);
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    router.delete("/:id", (0, asyncHandler_1.asyncHandler)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            const user = (0, ownership_1.requireUser)(req);
            const existing = yield (0, ownedCrud_service_1.getOwned)(delegate, req.params.id, {
                userId: user.userId,
                isAdmin: true,
            });
            if (policy === "clinical") {
                yield canMutateClinical(req, existing.userId);
            }
            else if (policy === "patientDocument") {
                const isOwner = existing.userId === user.userId;
                if (isOwner && existing.isVerified && !(0, rbac_1.isAdminRole)(user.role)) {
                    throw new ownership_1.HttpError(403, "Official hospital records cannot be deleted by patients");
                }
                if (!isOwner && !(0, rbac_1.isAdminRole)(user.role)) {
                    throw new ownership_1.HttpError(403, "Forbidden");
                }
            }
            else if (!(0, rbac_1.isAdminRole)(user.role) && existing.userId !== user.userId) {
                throw new ownership_1.HttpError(403, "Forbidden");
            }
            const deleted = yield (0, ownedCrud_service_1.deleteOwned)(delegate, req.params.id, {
                userId: user.userId,
                isAdmin: true,
            });
            (0, response_1.ok)(res, deleted, "Deleted");
        }
        catch (error) {
            (0, errors_1.handleRouteError)(error, res);
        }
    })));
    return router;
};
exports.createOwnedRouter = createOwnedRouter;
