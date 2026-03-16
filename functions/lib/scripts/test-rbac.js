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
process.env.OTEL_SDK_DISABLED = 'true';
process.env.GOOGLE_CLOUD_TRACE_ENABLED = 'false';
const admin = __importStar(require("firebase-admin"));
// Initialize with a service account that has privileges to impersonate or just use admin to check data
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
const auth = admin.auth();
const USERS = {
    owner: 'demo-owner', // uid from seed
    admin: 'demo-admin',
    worker: 'demo-worker'
};
const FARM_ID = 'demo-farm-1';
async function verifyClaims() {
    var _a;
    console.log('\n--- Verifying Custom Claims ---');
    for (const [role, uid] of Object.entries(USERS)) {
        try {
            const user = await auth.getUser(uid);
            const claims = user.customClaims || {};
            const farms = claims.farms || {};
            const userRole = (_a = farms[FARM_ID]) === null || _a === void 0 ? void 0 : _a.role;
            if (userRole === role) {
                console.log(`[PASS] User ${uid} has correct role '${role}' on ${FARM_ID}`);
            }
            else {
                console.error(`[FAIL] User ${uid} has role '${userRole}', expected '${role}'`);
            }
        }
        catch (e) {
            console.error(`[ERROR] Could not fetch user ${uid}:`, e);
        }
    }
}
async function verifyMembershipData() {
    console.log('\n--- Verifying Membership Data ---');
    for (const [role, uid] of Object.entries(USERS)) {
        const docId = `${FARM_ID}_${uid}`;
        const doc = await db.collection('farmMemberships').doc(docId).get();
        if (doc.exists) {
            const data = doc.data();
            if ((data === null || data === void 0 ? void 0 : data.role) === role && (data === null || data === void 0 ? void 0 : data.status) === 'active') {
                console.log(`[PASS] Membership ${docId} is valid (role: ${role})`);
            }
            else {
                console.error(`[FAIL] Membership ${docId} mismatch:`, data);
            }
        }
        else {
            console.error(`[FAIL] Membership ${docId} not found`);
        }
    }
}
async function main() {
    try {
        await verifyClaims();
        await verifyMembershipData();
        console.log('\n--- RBAC Verification Complete ---');
        process.exit(0);
    }
    catch (e) {
        console.error(e);
        process.exit(1);
    }
}
main();
//# sourceMappingURL=test-rbac.js.map