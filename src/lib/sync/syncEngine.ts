import { getLocalDb } from "../localdb/db";
import { db as firestore } from "../../config/firebase";
import { doc, setDoc, deleteDoc, collection, getDocs } from "firebase/firestore";
import { getCurrentFarmId } from "../data/auth";

export interface SyncOperation {
    op_id: string;
    farm_id: string;
    entity: string;
    action: 'create' | 'update' | 'delete';
    doc_id: string;
    payload_json: string;
    updated_at: number;
    attempts: number;
    status: 'pending' | 'failed';
    last_error: string | null;
}

export function generateId(): string {
    return crypto.randomUUID();
}

/**
 * Enqueue a new operation in the local sync_queue table.
 */
export async function enqueueSyncOperation(
    farmId: string,
    entity: string,
    action: 'create' | 'update' | 'delete',
    docId: string,
    payload: any
): Promise<void> {
    const db = await getLocalDb();
    const opId = generateId();
    const payloadJson = JSON.stringify(payload || {});
    const now = Date.now();

    await db.execute(
        `INSERT INTO sync_queue (op_id, farm_id, entity, action, doc_id, payload_json, updated_at, attempts, status, last_error)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 'pending', NULL)`,
        [opId, farmId, entity, action, docId, payloadJson, now]
    );

    // Optionally trigger an immediate flush attempt if online
    if (navigator.onLine) {
        flushSyncQueue().catch(e => console.error("Immediate flush error:", e));
    }
}

let isFlushing = false;

/**
 * Flush all pending sync_queue operations sequentially to Firestore.
 */
export async function flushSyncQueue(): Promise<void> {
    if (isFlushing || !navigator.onLine) return;
    try {
        isFlushing = true;
        const db = await getLocalDb();

        const pendingOps: SyncOperation[] = await db.select(
            `SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY updated_at ASC`
        );

        for (const op of pendingOps) {
            try {
                await processSyncOperation(op);

                // On success, remove from queue
                await db.execute(`DELETE FROM sync_queue WHERE op_id = ?1`, [op.op_id]);
            } catch (error: any) {
                console.error(`[SyncEngine] Error processing op ${op.op_id}:`, error);

                // Increment attempts and set error details
                await db.execute(
                    `UPDATE sync_queue 
                     SET attempts = attempts + 1, last_error = ?1, status = ?2 
                     WHERE op_id = ?3`,
                    [error.message, op.attempts >= 5 ? 'failed' : 'pending', op.op_id]
                );
            }
        }
    } finally {
        isFlushing = false;
    }
}

async function processSyncOperation(op: SyncOperation): Promise<void> {
    // Firestore Path: farms/{farmId}/{entity}/{docId}
    const docRef = doc(firestore, 'farms', op.farm_id, op.entity, op.doc_id);
    const payload = JSON.parse(op.payload_json);

    if (op.action === 'delete') {
        await deleteDoc(docRef);
    } else { // 'create' or 'update'
        // We use setDoc with merge:true for safe upserts based on updatedAt
        await setDoc(docRef, payload, { merge: true });
    }
}

/**
 * Perform a Pull Sync: Fetch the latest records from Firestore and update local DB.
 */
export async function performPullSync(): Promise<void> {
    if (!navigator.onLine) return;

    try {
        const farmId = getCurrentFarmId();
        const entities = [
            { collection: 'fields', table: 'fields' },
            { collection: 'feedRecords', table: 'feed_records' },
            { collection: 'lossRecords', table: 'loss_records' },
            { collection: 'sales', table: 'sales' },
            { collection: 'vaccinationSchedules', table: 'vaccination_schedules' }
        ];

        const localDb = await getLocalDb();

        for (const entity of entities) {
            const collRef = collection(firestore, 'farms', farmId, entity.collection);
            const snapshot = await getDocs(collRef);

            for (const docSnap of snapshot.docs) {
                const data = docSnap.data();
                const remoteUpdatedAt = data.updatedAt || 0;

                // Fetch local version to compare timestamps
                const localRecords: any[] = await localDb.select(
                    `SELECT updated_at FROM ${entity.table} WHERE id = ?1`,
                    [docSnap.id]
                );

                const localUpdatedAt = localRecords.length > 0 ? localRecords[0].updated_at : 0;

                if (remoteUpdatedAt >= localUpdatedAt) {
                    await localDb.execute(
                        `INSERT INTO ${entity.table} (id, farm_id, data, created_at, updated_at, deleted)
                         VALUES (?1, ?2, ?3, ?4, ?5, 0)
                         ON CONFLICT(id) DO UPDATE SET 
                            data = excluded.data, 
                            updated_at = excluded.updated_at,
                            deleted = 0`,
                        [docSnap.id, farmId, JSON.stringify(data), data.createdAt || remoteUpdatedAt, remoteUpdatedAt]
                    );
                }
            }
        }

        // Notify app that new local data might exist
        window.dispatchEvent(new CustomEvent('local-data-changed'));
    } catch (e) {
        console.error("[SyncEngine] Pull sync failed:", e);
    }
}

/**
 * Bootstraps the continuous sync intervals and event listeners.
 */
export function startSyncEngine() {
    console.log("[SyncEngine] Starting...");
    window.addEventListener('online', () => {
        console.log("[SyncEngine] App is online. Initiating flush and pull.");
        flushSyncQueue().then(() => performPullSync());
    });

    setInterval(() => {
        if (navigator.onLine) {
            flushSyncQueue().then(() => performPullSync());
        }
    }, 30000); // 30 seconds
}
