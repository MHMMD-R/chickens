/**
 * Cloud Functions for Admin Dashboard
 * Privileged operations with auth checks and audit logging
 */
import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { z } from "zod";

// Initialize Firebase Admin
admin.initializeApp();

const db = admin.firestore();
const auth = admin.auth();

// Types
interface CallableContext {
    auth?: {
        uid: string;
        token: admin.auth.DecodedIdToken;
    };
}

type UserRole = "owner" | "admin" | "supervisor" | "worker";

interface FarmClaim {
    role: UserRole;
    app: boolean;
    dashboard: boolean;
    status: "active" | "suspended" | "pending";
}

// Validation schemas
const inviteUserSchema = z.object({
    email: z.string().email(),
    farmId: z.string().min(1),
    role: z.enum(["admin", "supervisor", "worker"]),
    displayName: z.string().optional(),
    canUseApp: z.boolean().default(true),
    canUseDashboard: z.boolean().default(false),
});

const setUserRoleSchema = z.object({
    targetUserId: z.string().min(1),
    farmId: z.string().min(1),
    newRole: z.enum(["admin", "supervisor", "worker"]),
    canUseApp: z.boolean(),
    canUseDashboard: z.boolean(),
    reason: z.string().optional(),
});

const suspendUserSchema = z.object({
    targetUserId: z.string().min(1),
    farmId: z.string().min(1),
    reason: z.string().min(1),
});

// Helper: Check if user has required role
async function checkRole(
    uid: string,
    farmId: string,
    allowedRoles: UserRole[]
): Promise<boolean> {
    const userRecord = await auth.getUser(uid);
    const farms = userRecord.customClaims?.farms as Record<string, FarmClaim>;
    const userRole = farms?.[farmId]?.role;
    return userRole ? allowedRoles.includes(userRole) : false;
}

// Helper: Write audit log
async function writeAuditLog(params: {
    actorUid: string;
    action: string;
    farmId: string;
    targetUserId?: string;
    resourceId?: string;
    details: Record<string, unknown>;
    success: boolean;
    errorMessage?: string;
}): Promise<void> {
    const { actorUid, action, farmId, targetUserId, resourceId, details, success, errorMessage } = params;

    const userRecord = await auth.getUser(actorUid);

    await db.collection("auditLogs").add({
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        actorUid,
        actorEmail: userRecord.email,
        actorRole: (userRecord.customClaims?.farms as Record<string, FarmClaim>)?.[farmId]?.role,
        action,
        resourceType: "user",
        resourceId: resourceId || targetUserId || "system",
        farmId,
        details,
        success,
        errorMessage,
    });
}

// Helper: Update user custom claims
async function updateUserClaims(
    uid: string,
    farmId: string,
    claimData: FarmClaim | null
): Promise<void> {
    const userRecord = await auth.getUser(uid);
    const currentClaims = (userRecord.customClaims || {}) as Record<string, unknown>;
    const currentFarms = (currentClaims.farms || {}) as Record<string, FarmClaim>;

    const newFarms = { ...currentFarms };
    if (claimData) {
        newFarms[farmId] = claimData;
    } else {
        delete newFarms[farmId];
    }

    await auth.setCustomUserClaims(uid, {
        ...currentClaims,
        farms: newFarms,
    });
}

/**
 * Invite a new user to a farm
 * Requires: owner or admin role
 */
export const inviteUser = functions.https.onCall(async (data: unknown, context: CallableContext) => {
    // Auth check
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }

    const callerUid = context.auth.uid;

    // Validation
    const parseResult = inviteUserSchema.safeParse(data);
    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }

    const { email, farmId, role, displayName, canUseApp, canUseDashboard } = parseResult.data;

    try {
        // Role check - only owner can invite admin, owner/admin can invite others
        const allowedRoles: UserRole[] = role === "admin" ? ["owner"] : ["owner", "admin"];
        const hasPermission = await checkRole(callerUid, farmId, allowedRoles);
        if (!hasPermission) {
            throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
        }

        // Check if user already exists
        let targetUid: string;
        try {
            const existingUser = await auth.getUserByEmail(email);
            targetUid = existingUser.uid;

            // Check if already member
            const existingMembership = await db
                .collection("farmMemberships")
                .doc(`${farmId}_${targetUid}`)
                .get();

            if (existingMembership.exists) {
                throw new functions.https.HttpsError("already-exists", "المستخدم عضو بالفعل");
            }
        } catch (error: unknown) {
            // User doesn't exist, create new user
            if ((error as { code?: string }).code === "auth/user-not-found") {
                const newUser = await auth.createUser({
                    email,
                    displayName: displayName || email.split("@")[0],
                    password: Math.random().toString(36).slice(-8), // Temporary password
                });
                targetUid = newUser.uid;

                // TODO: Send invitation email with password reset link
            } else {
                throw error;
            }
        }

        // Create membership document
        await db
            .collection("farmMemberships")
            .doc(`${farmId}_${targetUid}`)
            .set({
                id: `${farmId}_${targetUid}`,
                farmId,
                userId: targetUid,
                role,
                canUseApp,
                canUseDashboard,
                invitedBy: callerUid,
                invitedAt: admin.firestore.FieldValue.serverTimestamp(),
                acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
                status: "active",
            });

        // Update custom claims
        await updateUserClaims(targetUid, farmId, {
            role,
            app: canUseApp,
            dashboard: canUseDashboard,
            status: "active"
        });

        // Write audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "user.invite",
            farmId,
            targetUserId: targetUid,
            details: { email, role, canUseApp, canUseDashboard },
            success: true,
        });

        return {
            success: true,
            userId: targetUid,
            message: "تمت الدعوة بنجاح",
        };
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "خطأ غير معروف";

        // Write failed audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "user.invite",
            farmId,
            details: { email, role },
            success: false,
            errorMessage,
        });

        if (error instanceof functions.https.HttpsError) {
            throw error;
        }

        throw new functions.https.HttpsError("internal", errorMessage);
    }
});

/**
 * Change a user's role on a farm
 * Requires: owner (for admin) or admin (for supervisor/worker)
 */
export const setUserRole = functions.https.onCall(async (data: unknown, context: CallableContext) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }

    const callerUid = context.auth.uid;

    const parseResult = setUserRoleSchema.safeParse(data);
    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }

    const { targetUserId, farmId, newRole, canUseApp, canUseDashboard, reason } = parseResult.data;

    // Prevent self-modification
    if (targetUserId === callerUid) {
        throw new functions.https.HttpsError("permission-denied", "لا يمكن تعديل صلاحياتك");
    }

    try {
        // Role check
        const allowedRoles: UserRole[] = newRole === "admin" ? ["owner"] : ["owner", "admin"];
        const hasPermission = await checkRole(callerUid, farmId, allowedRoles);
        if (!hasPermission) {
            throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
        }

        // Get current role
        const membershipRef = db.collection("farmMemberships").doc(`${farmId}_${targetUserId}`);
        const membership = await membershipRef.get();

        if (!membership.exists) {
            throw new functions.https.HttpsError("not-found", "العضوية غير موجودة");
        }

        const previousRole = membership.data()?.role as UserRole;

        // Update membership
        await membershipRef.update({
            role: newRole,
            canUseApp,
            canUseDashboard,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedBy: callerUid,
        });

        // Update custom claims
        await updateUserClaims(targetUserId, farmId, {
            role: newRole,
            app: canUseApp,
            dashboard: canUseDashboard,
            status: "active"
        });

        // Write audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "role.change",
            farmId,
            targetUserId,
            details: { previousRole, newRole, canUseApp, canUseDashboard, reason },
            success: true,
        });

        return {
            success: true,
            previousRole,
            newRole,
        };
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "خطأ غير معروف";

        await writeAuditLog({
            actorUid: callerUid,
            action: "role.change",
            farmId,
            targetUserId,
            details: { newRole, reason },
            success: false,
            errorMessage,
        });

        if (error instanceof functions.https.HttpsError) {
            throw error;
        }

        throw new functions.https.HttpsError("internal", errorMessage);
    }
});

/**
 * Suspend/remove a user from a farm
 * Requires: owner or admin
 */
export const suspendUser = functions.https.onCall(async (data: unknown, context: CallableContext) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }

    const callerUid = context.auth.uid;

    const parseResult = suspendUserSchema.safeParse(data);
    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }

    const { targetUserId, farmId, reason } = parseResult.data;

    // Prevent self-removal
    if (targetUserId === callerUid) {
        throw new functions.https.HttpsError("permission-denied", "لا يمكن إزالة نفسك");
    }

    try {
        // Role check - only owner can remove admin
        const targetMembership = await db
            .collection("farmMemberships")
            .doc(`${farmId}_${targetUserId}`)
            .get();

        if (!targetMembership.exists) {
            throw new functions.https.HttpsError("not-found", "العضوية غير موجودة");
        }

        const targetRole = targetMembership.data()?.role as UserRole;
        const allowedRoles: UserRole[] = targetRole === "owner" ? [] : targetRole === "admin" ? ["owner"] : ["owner", "admin"];

        if (allowedRoles.length === 0) {
            throw new functions.https.HttpsError("permission-denied", "لا يمكن إزالة المالك");
        }

        const hasPermission = await checkRole(callerUid, farmId, allowedRoles);
        if (!hasPermission) {
            throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
        }

        // Update membership status
        await targetMembership.ref.update({
            status: "suspended",
            suspendedAt: admin.firestore.FieldValue.serverTimestamp(),
            suspendedBy: callerUid,
            suspendReason: reason,
        });

        // Remove from custom claims
        await updateUserClaims(targetUserId, farmId, null);

        // Write audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "user.suspend",
            farmId,
            targetUserId,
            details: { reason, previousRole: targetRole },
            success: true,
        });

        return {
            success: true,
            message: "تم تعليق المستخدم",
        };
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "خطأ غير معروف";

        await writeAuditLog({
            actorUid: callerUid,
            action: "user.suspend",
            farmId,
            targetUserId,
            details: { reason },
            success: false,
            errorMessage,
        });

        if (error instanceof functions.https.HttpsError) {
            throw error;
        }

        throw new functions.https.HttpsError("internal", errorMessage);
    }
});

const alertActionSchema = z.object({
    alertId: z.string().min(1),
});

/**
 * Acknowledge a system alert
 * Allowed: owner, admin, supervisor
 */
export const acknowledgeAlert = functions.https.onCall(async (data: unknown, context: CallableContext) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }

    const callerUid = context.auth.uid;
    const parseResult = alertActionSchema.safeParse(data);

    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }

    const { alertId } = parseResult.data;

    try {
        const alertRef = db.collection("systemAlerts").doc(alertId);

        // Transaction to ensure atomicity and RBAC
        await db.runTransaction(async (transaction) => {
            const alertDoc = await transaction.get(alertRef);
            if (!alertDoc.exists) {
                throw new functions.https.HttpsError("not-found", "التنبيه غير موجود");
            }

            const alertData = alertDoc.data();
            const farmId = alertData?.farmId;

            // RBAC Check: Must have farmId
            if (!farmId) {
                throw new functions.https.HttpsError("failed-precondition", "التنبيه غير مرتبط بمزرعة");
            }

            const hasPermission = await checkRole(callerUid, farmId, ["owner", "admin", "supervisor"]);
            if (!hasPermission) {
                throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
            }

            if (alertData?.status !== "new") {
                throw new functions.https.HttpsError("failed-precondition", "التنبيه ليس في حالة جديدة");
            }

            transaction.update(alertRef, {
                status: "acknowledged",
                acknowledgedAt: admin.firestore.FieldValue.serverTimestamp(),
                acknowledgedBy: callerUid,
            });
        });

        // Audit Log
        // Fetch farmId again or assume it from transaction? 
        // We can't easily get it out of transaction without returning it.
        // We'll re-fetch or use a separate read? No, that's inefficient.
        // Better: Reading specific doc fields outside transaction is racy but acceptable for audit log context 
        // OR just simple read since we know it exists.
        const alertSnap = await alertRef.get();
        const finalFarmId = alertSnap.data()?.farmId || "system"; // Should be there per check above

        await writeAuditLog({
            actorUid: callerUid,
            action: "alert.acknowledge",
            farmId: finalFarmId,
            resourceId: alertId,
            details: { alertId },
            success: true,
        });

        return { success: true };

    } catch (error: unknown) {
        console.error("Acknowledge Alert Error", error);
        const errorMessage = error instanceof Error ? error.message : "خطأ غير معروف";

        // Log failure - attempt to get farmId if possible, else system
        await writeAuditLog({
            actorUid: callerUid,
            action: "alert.acknowledge",
            farmId: "system", // Fallback on error
            resourceId: alertId,
            details: { alertId },
            success: false,
            errorMessage,
        });

        if (error instanceof functions.https.HttpsError) throw error;
        throw new functions.https.HttpsError("internal", errorMessage);
    }
});

/**
 * Resolve a system alert
 * Allowed: owner, admin, supervisor
 */
export const resolveAlert = functions.https.onCall(async (data: unknown, context: CallableContext) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }

    const callerUid = context.auth.uid;
    const parseResult = alertActionSchema.safeParse(data);

    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }

    const { alertId } = parseResult.data;

    try {
        const alertRef = db.collection("systemAlerts").doc(alertId);

        await db.runTransaction(async (transaction) => {
            const alertDoc = await transaction.get(alertRef);
            if (!alertDoc.exists) {
                throw new functions.https.HttpsError("not-found", "التنبيه غير موجود");
            }

            const alertData = alertDoc.data();
            const farmId = alertData?.farmId;

            // RBAC Check
            if (!farmId) {
                throw new functions.https.HttpsError("failed-precondition", "التنبيه غير مرتبط بمزرعة");
            }

            const hasPermission = await checkRole(callerUid, farmId, ["owner", "admin", "supervisor"]);
            if (!hasPermission) {
                throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
            }

            // Status transition check
            if (!["new", "acknowledged"].includes(alertData?.status)) {
                throw new functions.https.HttpsError("failed-precondition", "حالة التنبيه لا تسمح بالحل (يجب أن تكون جديدة أو مستلمة)");
            }

            transaction.update(alertRef, {
                status: "resolved",
                resolvedAt: admin.firestore.FieldValue.serverTimestamp(),
                resolvedBy: callerUid,
            });
        });

        const alertSnap = await alertRef.get();
        const finalFarmId = alertSnap.data()?.farmId || "system";

        await writeAuditLog({
            actorUid: callerUid,
            action: "alert.resolve",
            farmId: finalFarmId,
            resourceId: alertId,
            details: { alertId },
            success: true,
        });

    } catch (error: unknown) {
        console.error("Resolve Alert Error", error);
        const errorMessage = error instanceof Error ? error.message : "خطأ غير معروف";

        await writeAuditLog({
            actorUid: callerUid,
            action: "alert.resolve",
            farmId: "system",
            resourceId: alertId,
            details: { alertId },
            success: false,
            errorMessage,
        });

        if (error instanceof functions.https.HttpsError) throw error;
        throw new functions.https.HttpsError("internal", errorMessage);
    }
});
