import { limits } from "../middleware/rate-limit.js";
import { Router } from "express";
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../prisma.js";

import { sendAdminInvitationEmail } from "../services/email.service.js";

import {
  requireAuth,
  requireSuperAdmin,
} from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth, requireSuperAdmin);

router.post("/", limits.moderation, async (req, res) => {
  try {
    const { email, permission } = req.body ?? {};
    const fullName = req.body?.fullName;

    if (typeof fullName !== "string" || !fullName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Administrator full name is required.",
      });
    }

    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof permission !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid email and permissions are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const allowedPermissions = [
      "MANAGE_MECHANICS",
      "MANAGE_SPARE_PARTS",
      "MANAGE_TOWING",
    ];

    if (!allowedPermissions.includes(permission)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator permission.",
      });
    }

    // Development only: fall back to this server's own invitation page when ADMIN_ACTIVATION_URL is not set.
    const activationBaseUrl =
      process.env.ADMIN_ACTIVATION_URL ??
      (process.env.NODE_ENV !== "production"
        ? `http://localhost:${process.env.PORT || 5000}/api/auth/admin/open-invitation`
        : undefined);

    if (!activationBaseUrl) {
      return res.status(500).json({ success: false, message: "Admin activation URL is not configured." });
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const result = await prisma.$transaction(async tx => {
      // A first invitation has no row to lock. Serialize only requests for this address.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"admin-invitation:" + normalizedEmail}, 0))`;
      const account = await tx.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
      if (account) return { conflict: "An account with this email already exists." };
      const active = await tx.adminInvitation.findFirst({
        where: { email: normalizedEmail, status: "PENDING", expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (active) return { conflict: "An active invitation already exists." };
      const invitation = await tx.adminInvitation.create({
        data: {
          email: normalizedEmail, fullName: fullName.trim(), tokenHash, permission,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          invitedById: res.locals.authUser.id,
        },
      });
      return { invitation };
    });
    if (!result.invitation) return res.status(409).json({ success: false, message: result.conflict });
    const { invitation } = result;

    const activationLink = `${activationBaseUrl}?token=${encodeURIComponent(token)}`;

    const expoGoEmailBase =
      process.env.NODE_ENV !== "production"
        ? process.env.EXPO_GO_ACTIVATION_URL
        : undefined;

    try {
      await sendAdminInvitationEmail({
        to: invitation.email,
        fullName: invitation.fullName,
        permission: invitation.permission,
        activationLink,
        expoGoActivationLink: expoGoEmailBase
          ? `${expoGoEmailBase}?token=${encodeURIComponent(token)}`
          : undefined,
      });
    } catch (emailError) {
      console.error("Invitation email error:", emailError);

      await prisma.adminInvitation.deleteMany({
        where: { id: invitation.id, status: "PENDING" },
      });

      return res.status(502).json({
        success: false,
        message: "Invitation email could not be sent. Please try again.",
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: res.locals.authUser.id,
        action: "ADMIN_INVITATION_CREATED",
        targetId: invitation.id,
        details: { permission: invitation.permission },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Administrator invitation created and email sent.",
      invitation: {
        id: invitation.id,
        email: invitation.email,
        fullName: invitation.fullName,
        status: invitation.status,
        permission: invitation.permission,
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (error) {
    console.error("Create invitation error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
});
router.get("/", async (_req, res) => {
  try {
    const [users, invitations] = await Promise.all([
      prisma.user.findMany({
        where: { role: "ADMIN" },
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          adminPermissions: {
            select: { permission: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),

      prisma.adminInvitation.findMany({
        where: { status: "PENDING" },
        select: {
          id: true,
          fullName: true,
          email: true,
          permission: true,
          status: true,
          expiresAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return res.status(200).json({
      success: true,
      admins: users,
      invitations,
    });
  } catch (error) {
    console.error("List administrators error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load administrators.",
    });
  }
});
router.patch("/:id/revoke", async (req, res) => {
  try {
    const invitationId = req.params.id;

    if (typeof invitationId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation ID.",
      });
    }

    const result = await prisma.adminInvitation.updateMany({
      where: {
        id: invitationId,
        status: "PENDING",
      },
      data: {
        status: "REVOKED",
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Pending invitation not found.",
      });
    }

    await prisma.auditLog.create({
      data: { actorId: res.locals.authUser.id, action: "ADMIN_INVITATION_REVOKED", targetId: invitationId },
    });

    return res.status(200).json({
      success: true,
      message: "Invitation revoked successfully.",
    });
  } catch (error) {
    console.error("Revoke invitation error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to revoke invitation.",
    });
  }
});
router.patch("/:id/status", async (req, res) => {
  try {
    const id = req.params.id;
    const { status } = req.body ?? {};

    if (typeof id !== "string" || !["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID or status.",
      });
    }

    const result = await prisma.user.updateMany({
      where: {
        id,
        role: "ADMIN",
        status: status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
      },
      data: { status },
    });

    if (result.count === 0) {
      return res.status(409).json({
        success: false,
        message: "Administrator not found or status already updated.",
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: res.locals.authUser.id,
        action: status === "SUSPENDED" ? "ADMIN_SUSPENDED" : "ADMIN_REACTIVATED",
        targetId: id,
      },
    });

    return res.json({
      success: true,
      message: `Administrator status changed to ${status}.`,
    });
  } catch (error) {
    console.error("Update admin status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update administrator status.",
    });
  }
});
export default router;
