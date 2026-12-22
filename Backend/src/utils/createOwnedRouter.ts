import { Router, Request, Response } from "express";
import { decodeToken } from "../helpers/middleware/VerifyToken";
import { isAdminRole } from "../helpers/middleware/rbac";
import {
  createOwned,
  deleteOwned,
  getOwned,
  listOwned,
} from "../services/ownedCrud.service";
import { asyncHandler } from "./asyncHandler";
import { handleRouteError } from "./errors";
import {
  assertClinicalWriter,
  assertDoctorCanAccessPatient,
  getActorDoctorId,
  HttpError,
  requireUser,
  resolveTargetUserId,
} from "./ownership";
import { created, ok } from "./response";

type Delegate = {
  findMany: (args: any) => Promise<any[]>;
  findFirst: (args: any) => Promise<any | null>;
  create: (args: any) => Promise<any>;
  update: (args: any) => Promise<any>;
  delete: (args: any) => Promise<any>;
  count: (args: any) => Promise<number>;
};

export type WritePolicy = "owner" | "clinical" | "patientDocument" | "ownerOrClinical";

type Options = {
  sanitizeCreate?: (body: Record<string, unknown>) => Record<string, unknown>;
  sanitizeUpdate?: (body: Record<string, unknown>) => Record<string, unknown>;
  include?: Record<string, unknown>;
  listExtraWhere?: (
    query: Record<string, unknown>
  ) => Record<string, unknown>;
  /** owner = patient self-service; clinical = doctor/admin only; patientDocument = patient uploads unmarked as official */
  writePolicy?: WritePolicy;
};

export const createOwnedRouter = (delegate: Delegate, options: Options = {}) => {
  const router = Router();
  router.use(decodeToken);
  const policy = options.writePolicy || "owner";

  const canMutateClinical = async (req: Request, rowUserId?: string) => {
    const actor = await assertClinicalWriter(req);
    if (actor.isAdmin) return actor;
    if (rowUserId && rowUserId !== actor.user.userId) {
      await assertDoctorCanAccessPatient(actor.doctorId!, rowUserId);
    }
    return actor;
  };

  router.get(
    "/",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const user = requireUser(req);
        let scopeUserId: string | undefined = user.userId;

        if (isAdminRole(user.role)) {
          scopeUserId =
            typeof req.query.userId === "string" ? req.query.userId : undefined;
        } else if (typeof req.query.userId === "string" && req.query.userId) {
          const doctorId = await getActorDoctorId(user.userId);
          if (!doctorId) throw new HttpError(403, "Forbidden");
          await assertDoctorCanAccessPatient(doctorId, req.query.userId);
          scopeUserId = req.query.userId;
        }

        const result = await listOwned(
          delegate,
          scopeUserId,
          req.query as Record<string, unknown>,
          options.listExtraWhere?.(req.query as Record<string, unknown>) ?? {}
        );
        ok(res, result);
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  router.get(
    "/:id",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const user = requireUser(req);
        const row = await getOwned(delegate, req.params.id, {
          userId: user.userId,
          isAdmin: true,
        });
        if (isAdminRole(user.role) || row.userId === user.userId) {
          ok(res, row);
          return;
        }
        const doctorId = await getActorDoctorId(user.userId);
        if (!doctorId) throw new HttpError(403, "Forbidden");
        await assertDoctorCanAccessPatient(doctorId, row.userId);
        ok(res, row);
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  router.post(
    "/",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const user = requireUser(req);
        let userId = resolveTargetUserId(
          req,
          typeof req.body?.userId === "string" ? req.body.userId : undefined
        );

        if (policy === "clinical") {
          const actor = await assertClinicalWriter(req);
          const patientId =
            typeof req.body?.userId === "string" ? req.body.userId : undefined;
          if (!patientId) {
            throw new HttpError(400, "userId (patient) is required");
          }
          if (!actor.isAdmin) {
            await assertDoctorCanAccessPatient(actor.doctorId!, patientId);
          }
          userId = patientId;
        } else if (policy === "ownerOrClinical") {
          const requested =
            typeof req.body?.userId === "string" ? req.body.userId : undefined;
          if (requested && requested !== user.userId) {
            const actor = await assertClinicalWriter(req);
            if (!actor.isAdmin) {
              await assertDoctorCanAccessPatient(actor.doctorId!, requested);
            }
            userId = requested;
          } else {
            userId = user.userId;
          }
        }

        const data = options.sanitizeCreate
          ? options.sanitizeCreate(req.body || {})
          : { ...(req.body || {}) };
        delete (data as any).userId;
        delete (data as any).id;

        if (policy === "patientDocument") {
          (data as any).isVerified = false;
        }

        const row = await createOwned(delegate, userId, data);
        created(res, row);
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  const mutate = async (req: Request, res: Response) => {
    const user = requireUser(req);
    const existing = await getOwned(delegate, req.params.id, {
      userId: user.userId,
      isAdmin: true,
    });

    if (policy === "clinical") {
      await canMutateClinical(req, existing.userId);
    } else if (policy === "patientDocument") {
      const doctorId = await getActorDoctorId(user.userId);
      const isOwner = existing.userId === user.userId;
      if (!isAdminRole(user.role) && !doctorId && !isOwner) {
        throw new HttpError(403, "Forbidden");
      }
      if (isOwner && !isAdminRole(user.role) && !doctorId && existing.isVerified) {
        throw new HttpError(403, "Official hospital records cannot be edited by patients");
      }
    } else if (!isAdminRole(user.role) && existing.userId !== user.userId) {
      throw new HttpError(403, "Forbidden");
    }

    const data = options.sanitizeUpdate
      ? options.sanitizeUpdate(req.body || {})
      : { ...(req.body || {}) };
    delete (data as any).userId;
    delete (data as any).id;

    if (policy === "patientDocument" && !isAdminRole(user.role)) {
      const doctorId = await getActorDoctorId(user.userId);
      if (!doctorId) {
        delete (data as any).isVerified;
      }
    }

    const updated = await delegate.update({
      where: { id: req.params.id },
      data,
    });
    ok(res, updated, "Updated");
  };

  router.put(
    "/:id",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        await mutate(req, res);
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  router.patch(
    "/:id",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        await mutate(req, res);
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  router.delete(
    "/:id",
    asyncHandler(async (req: Request, res: Response) => {
      try {
        const user = requireUser(req);
        const existing = await getOwned(delegate, req.params.id, {
          userId: user.userId,
          isAdmin: true,
        });

        if (policy === "clinical") {
          await canMutateClinical(req, existing.userId);
        } else if (policy === "patientDocument") {
          const isOwner = existing.userId === user.userId;
          if (isOwner && existing.isVerified && !isAdminRole(user.role)) {
            throw new HttpError(
              403,
              "Official hospital records cannot be deleted by patients"
            );
          }
          if (!isOwner && !isAdminRole(user.role)) {
            throw new HttpError(403, "Forbidden");
          }
        } else if (!isAdminRole(user.role) && existing.userId !== user.userId) {
          throw new HttpError(403, "Forbidden");
        }

        const deleted = await deleteOwned(delegate, req.params.id, {
          userId: user.userId,
          isAdmin: true,
        });
        ok(res, deleted, "Deleted");
      } catch (error) {
        handleRouteError(error, res);
      }
    })
  );

  return router;
};
