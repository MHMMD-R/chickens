process.env.OTEL_SDK_DISABLED = 'true';
process.env.GOOGLE_CLOUD_TRACE_ENABLED = 'false';
import * as admin from 'firebase-admin';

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
    console.log('\n--- Verifying Custom Claims ---');
    for (const [role, uid] of Object.entries(USERS)) {
        try {
            const user = await auth.getUser(uid);
            const claims = user.customClaims || {};
            const farms = claims.farms as Record<string, { role: string }> || {};

            const userRole = farms[FARM_ID]?.role;

            if (userRole === role) {
                console.log(`[PASS] User ${uid} has correct role '${role}' on ${FARM_ID}`);
            } else {
                console.error(`[FAIL] User ${uid} has role '${userRole}', expected '${role}'`);
            }
        } catch (e) {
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
            if (data?.role === role && data?.status === 'active') {
                console.log(`[PASS] Membership ${docId} is valid (role: ${role})`);
            } else {
                console.error(`[FAIL] Membership ${docId} mismatch:`, data);
            }
        } else {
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
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

main();
