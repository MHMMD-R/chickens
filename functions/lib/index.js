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
Object.defineProperty(exports, "__esModule", { value: true });
exports.suspendUser = exports.setUserRole = exports.inviteUser = void 0;
/**
 * Cloud Functions for Admin Dashboard
 * Privileged operations with auth checks and audit logging
 */
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
const zod_1 = require("zod");
// Initialize Firebase Admin
admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();
// Validation schemas
const inviteUserSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    farmId: zod_1.z.string().min(1),
    role: zod_1.z.enum(["admin", "supervisor", "worker"]),
    displayName: zod_1.z.string().optional(),
});
const setUserRoleSchema = zod_1.z.object({
    targetUserId: zod_1.z.string().min(1),
    farmId: zod_1.z.string().min(1),
    newRole: zod_1.z.enum(["admin", "supervisor", "worker"]),
    reason: zod_1.z.string().optional(),
});
const suspendUserSchema = zod_1.z.object({
    targetUserId: zod_1.z.string().min(1),
    farmId: zod_1.z.string().min(1),
    reason: zod_1.z.string().min(1),
});
// Helper: Check if user has required role
async function checkRole(uid, farmId, allowedRoles) {
    var _a, _b;
    const userRecord = await auth.getUser(uid);
    const farms = (_a = userRecord.customClaims) === null || _a === void 0 ? void 0 : _a.farms;
    const userRole = (_b = farms === null || farms === void 0 ? void 0 : farms[farmId]) === null || _b === void 0 ? void 0 : _b.role;
    return userRole ? allowedRoles.includes(userRole) : false;
}
// Helper: Write audit log
async function writeAuditLog(params) {
    var _a, _b, _c;
    const { actorUid, action, farmId, targetUserId, details, success, errorMessage } = params;
    const userRecord = await auth.getUser(actorUid);
    await db.collection("auditLogs").add({
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        actorUid,
        actorEmail: userRecord.email,
        actorRole: (_c = (_b = (_a = userRecord.customClaims) === null || _a === void 0 ? void 0 : _a.farms) === null || _b === void 0 ? void 0 : _b[farmId]) === null || _c === void 0 ? void 0 : _c.role,
        action,
        resourceType: "user",
        resourceId: targetUserId || "system",
        farmId,
        details,
        success,
        errorMessage,
    });
}
// Helper: Update user custom claims
async function updateUserClaims(uid, farmId, role) {
    const userRecord = await auth.getUser(uid);
    const currentClaims = (userRecord.customClaims || {});
    const currentFarms = (currentClaims.farms || {});
    const newFarms = Object.assign({}, currentFarms);
    if (role) {
        newFarms[farmId] = { role };
    }
    else {
        delete newFarms[farmId];
    }
    await auth.setCustomUserClaims(uid, Object.assign(Object.assign({}, currentClaims), { farms: newFarms }));
}
/**
 * Invite a new user to a farm
 * Requires: owner or admin role
 */
exports.inviteUser = functions.https.onCall(async (data, context) => {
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
    const { email, farmId, role, displayName } = parseResult.data;
    try {
        // Role check - only owner can invite admin, owner/admin can invite others
        const allowedRoles = role === "admin" ? ["owner"] : ["owner", "admin"];
        const hasPermission = await checkRole(callerUid, farmId, allowedRoles);
        if (!hasPermission) {
            throw new functions.https.HttpsError("permission-denied", "لا تملك الصلاحية");
        }
        // Check if user already exists
        let targetUid;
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
        }
        catch (error) {
            // User doesn't exist, create new user
            if (error.code === "auth/user-not-found") {
                const newUser = await auth.createUser({
                    email,
                    displayName: displayName || email.split("@")[0],
                    password: Math.random().toString(36).slice(-8), // Temporary password
                });
                targetUid = newUser.uid;
                // TODO: Send invitation email with password reset link
            }
            else {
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
            invitedBy: callerUid,
            invitedAt: admin.firestore.FieldValue.serverTimestamp(),
            acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
            status: "active",
        });
        // Update custom claims
        await updateUserClaims(targetUid, farmId, role);
        // Write audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "user.invite",
            farmId,
            targetUserId: targetUid,
            details: { email, role },
            success: true,
        });
        return {
            success: true,
            userId: targetUid,
            message: "تمت الدعوة بنجاح",
        };
    }
    catch (error) {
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
exports.setUserRole = functions.https.onCall(async (data, context) => {
    var _a;
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "يجب تسجيل الدخول");
    }
    const callerUid = context.auth.uid;
    const parseResult = setUserRoleSchema.safeParse(data);
    if (!parseResult.success) {
        throw new functions.https.HttpsError("invalid-argument", "بيانات غير صالحة");
    }
    const { targetUserId, farmId, newRole, reason } = parseResult.data;
    // Prevent self-modification
    if (targetUserId === callerUid) {
        throw new functions.https.HttpsError("permission-denied", "لا يمكن تعديل صلاحياتك");
    }
    try {
        // Role check
        const allowedRoles = newRole === "admin" ? ["owner"] : ["owner", "admin"];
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
        const previousRole = (_a = membership.data()) === null || _a === void 0 ? void 0 : _a.role;
        // Update membership
        await membershipRef.update({
            role: newRole,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedBy: callerUid,
        });
        // Update custom claims
        await updateUserClaims(targetUserId, farmId, newRole);
        // Write audit log
        await writeAuditLog({
            actorUid: callerUid,
            action: "role.change",
            farmId,
            targetUserId,
            details: { previousRole, newRole, reason },
            success: true,
        });
        return {
            success: true,
            previousRole,
            newRole,
        };
    }
    catch (error) {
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
exports.suspendUser = functions.https.onCall(async (data, context) => {
    var _a;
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
        const targetRole = (_a = targetMembership.data()) === null || _a === void 0 ? void 0 : _a.role;
        const allowedRoles = targetRole === "owner" ? [] : targetRole === "admin" ? ["owner"] : ["owner", "admin"];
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
    }
    catch (error) {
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
//# sourceMappingURL=index.js.map