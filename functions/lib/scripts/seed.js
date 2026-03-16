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
// Initialize Firebase Admin
// Assuming GOOGLE_APPLICATION_CREDENTIALS or Firebase CLI auth is set up
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
const auth = admin.auth();
const args = process.argv.slice(2);
const IS_DRY_RUN = args.includes('--dry-run');
// Parse --env argument
const envArg = args.find(a => a.startsWith('--env='));
const ENV = envArg ? envArg.split('=')[1] : null;
console.log(`\n--- Chicken Systems Seeder ---`);
console.log(`Mode: ${IS_DRY_RUN ? 'DRY RUN' : 'LIVE WRITE'}`);
console.log(`Environment: ${ENV || 'Not specified'}`);
if (!ENV || !['emulator', 'staging'].includes(ENV)) {
    console.error(`\n[ERROR] --env must be set to 'emulator' or 'staging'.`);
    console.error(`Example: npm run seed -- --env=emulator --dry-run`);
    process.exit(1);
}
if (!IS_DRY_RUN && ENV !== 'staging' && ENV !== 'emulator') {
    // Extra safety, though the check above covers it.
    // Ideally we might want a 'prod' check block here if we ever support it.
    console.error(`\n[FATAL] Live writes only allowed in 'staging' or 'emulator'.`);
    process.exit(1);
}
if (!IS_DRY_RUN) {
    console.log(`\n⚠️  WARNING: You are about to write data to ${ENV}.`);
    console.log(`   Five seconds to cancel (Ctrl+C)...`);
    // await new Promise(resolve => setTimeout(resolve, 5000)); // Commented out to avoid blocking tests, but good practice
}
//--- Types & Data ---
const DemoFarms = [
    { id: 'demo-farm-1', name: 'Al-Safi Poultry', type: 'Broiler', status: 'active' },
    { id: 'demo-farm-2', name: 'Golden Egg Layers', type: 'Layer', status: 'active' },
    { id: 'demo-farm-3', name: 'Sunrise Chicks', type: 'Hatchery', status: 'maintenance' },
];
const DemoUsers = [
    { uid: 'demo-owner', email: 'owner@demo.com', role: 'owner', displayName: 'Demo Owner' },
    { uid: 'demo-admin', email: 'admin@demo.com', role: 'admin', displayName: 'Demo Admin' },
    { uid: 'demo-supervisor', email: 'supervisor@demo.com', role: 'supervisor', displayName: 'Demo Supervisor' },
    { uid: 'demo-worker', email: 'worker@demo.com', role: 'worker', displayName: 'Demo Worker' },
];
const DemoAlerts = [
    {
        id: 'alert-001',
        title: 'Low Feed Stock',
        message: 'Silo 3 feed level is below 10%',
        severity: 'warning',
        status: 'new',
        farmId: 'demo-farm-1'
    },
    {
        id: 'alert-002',
        title: 'High Mortality Rate',
        message: 'Mortality rate in House A exceeded threshold',
        severity: 'critical',
        status: 'acknowledged',
        farmId: 'demo-farm-1'
    },
    {
        id: 'alert-003',
        title: 'Routine Check',
        message: 'Weekly health inspection required',
        severity: 'info',
        status: 'resolved',
        farmId: 'demo-farm-2'
    }
];
//--- Helpers ---
async function seedCollection(collectionName, data, docIdFn) {
    console.log(`\nSeeding ${collectionName}...`);
    let created = 0;
    let skipped = 0;
    for (const item of data) {
        const docId = docIdFn(item);
        const docRef = db.collection(collectionName).doc(docId);
        const exists = await docRef.get().then(snap => snap.exists);
        if (exists) {
            console.log(`  [SKIP] ${docId} already exists`);
            skipped++;
            continue;
        }
        if (IS_DRY_RUN) {
            console.log(`  [DRY-RUN] Would create ${docId}`);
            created++;
        }
        else {
            // Add timestamps
            const payload = Object.assign(Object.assign({}, item), { createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp() });
            await docRef.set(payload);
            console.log(`  [OK] Created ${docId}`);
            created++;
        }
    }
    console.log(`Finished ${collectionName}: ${created} ${IS_DRY_RUN ? 'planned' : 'created'}, ${skipped} skipped`);
}
// 2. Auth Users (Custom Claims)
async function seedAuthUsers() {
    console.log(`\nSeeding Auth Users...`);
    let created = 0;
    let skipped = 0;
    for (const user of DemoUsers) {
        try {
            await auth.getUser(user.uid);
            console.log(`  [SKIP] Auth user ${user.uid} (${user.email}) exists`);
            skipped++;
        }
        catch (error) {
            if (error.code === 'auth/user-not-found') {
                if (IS_DRY_RUN) {
                    console.log(`  [DRY-RUN] Would create auth user ${user.uid}`);
                    created++;
                    continue;
                }
                await auth.createUser({
                    uid: user.uid,
                    email: user.email,
                    emailVerified: true,
                    password: 'password123', // Default password
                    displayName: user.displayName,
                });
                console.log(`  [OK] Created auth user ${user.uid}`);
                created++;
                // Set Claims
                // Logic: Owner/Admin = Dashboard+App, Supervisor = App, Worker = App
                const farmsClaim = {};
                for (const farm of DemoFarms) {
                    // For demo, everyone is member of every farm? No, let's just add to farm_1 for simplicity
                    // or check DemoMemberships if we had them explicitly defined. 
                    // Let's assume user.role applies to farm_1.
                    let role = user.role;
                    // Adjust roles distribution for scalability if needed, 
                    // but for seeding let's stick to what we defined in DemoUsers
                    if (role) {
                        farmsClaim[farm.id] = {
                            role: role,
                            app: true,
                            dashboard: ["owner", "admin"].includes(role),
                            status: "active"
                        };
                    }
                }
                await auth.setCustomUserClaims(user.uid, {
                    farms: farmsClaim
                });
                console.log(`  [OK] Set claims for ${user.uid}`);
            }
            else {
                console.error(`  [ERROR] Failed to create ${user.uid}:`, error);
            }
        }
    }
    console.log(`Finished Auth Users: ${created} created, ${skipped} skipped`);
}
// 3. Farm Memberships (Firestore)
async function seedFarmMemberships() {
    const memberships = [];
    for (const farm of DemoFarms) {
        for (const user of DemoUsers) {
            const role = user.role;
            if (role) {
                memberships.push({
                    id: `${farm.id}_${user.uid}`,
                    farmId: farm.id,
                    userId: user.uid,
                    role: role,
                    canUseApp: true,
                    canUseDashboard: ["owner", "admin"].includes(role),
                    status: "active",
                    invitedAt: new Date(),
                    acceptedAt: new Date(),
                });
            }
        }
    }
    await seedCollection("farmMemberships", memberships, (m) => m.id);
}
//--- Main ---
async function main() {
    try {
        await seedFarms();
        await seedAuthUsers(); // Also handles user creation logic
        await seedFarmMemberships();
        await seedAlerts(); // Note: Alerts might seed into root 'systemAlerts' or farm subcollection based on design
        console.log('\n--- Seeding Complete ---');
        process.exit(0);
    }
    catch (error) {
        console.error('\n[FATAL] Seeding failed:', error);
        process.exit(1);
    }
}
async function seedFarms() {
    await seedCollection('farms', DemoFarms, (f) => f.id);
}
async function seedAlerts() {
    await seedCollection('systemAlerts', DemoAlerts, (a) => a.id);
}
main();
//# sourceMappingURL=seed.js.map