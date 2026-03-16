import { getLocalDb } from "../localdb/db";
import { enqueueSyncOperation, generateId } from "../sync/syncEngine";

export interface FeedRecord {
    id: string;
    fieldName: string;
    todayKg: number;
    yesterdayKg: number;
    date: string; // YYYY-MM-DD
    createdAt: number;
    updatedAt: number;
}

export type CreateFeedData = Omit<FeedRecord, "id" | "createdAt" | "updatedAt">;
export type UpdateFeedData = Partial<CreateFeedData>;

type Unsubscribe = () => void;

export function subscribeToFeedRecords(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (records: FeedRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: Array<{ data: string }> = await db.select(
                `SELECT data FROM feed_records WHERE farm_id = $1 AND deleted = 0`,
                [farmId],
            );

            if (!isActive) return;

            const records = results
                .map((row) => JSON.parse(row.data) as FeedRecord)
                .sort((a, b) => {
                    const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
                    return dateDiff !== 0 ? dateDiff : b.createdAt - a.createdAt;
                });

            onData(records);
        } catch (error: any) {
            console.error("[feeding] Local DB error:", error?.message || error);
            if (isActive) onError?.(error);
        }
    };

    void fetchLocalData();

    const listener = () => {
        if (isActive) {
            void fetchLocalData();
        }
    };
    window.addEventListener("local-data-changed", listener);

    return () => {
        isActive = false;
        window.removeEventListener("local-data-changed", listener);
    };
}

export async function createFeedRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateFeedData,
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newRecord: FeedRecord = {
        id,
        ...data,
        createdAt: now,
        updatedAt: now,
    };

    await db.execute(
        `INSERT INTO feed_records (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newRecord), now, now],
    );

    await enqueueSyncOperation(farmId, "feedRecords", "create", id, newRecord);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
    return id;
}

export async function updateFeedRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    recordId: string,
    data: UpdateFeedData,
): Promise<void> {
    const db = await getLocalDb();
    const results: Array<{ data: string }> = await db.select(
        `SELECT data FROM feed_records WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [recordId, farmId],
    );

    if (results.length === 0) {
        throw new Error("Feed record not found locally");
    }

    const existing = JSON.parse(results[0].data) as FeedRecord;
    const updated: FeedRecord = {
        ...existing,
        ...data,
        updatedAt: Date.now(),
    };

    await db.execute(
        `UPDATE feed_records SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, recordId, farmId],
    );

    await enqueueSyncOperation(farmId, "feedRecords", "update", recordId, updated);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
}

export async function deleteFeedRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    recordId: string,
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();

    await db.execute(
        `UPDATE feed_records SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`,
        [now, recordId, farmId],
    );

    await enqueueSyncOperation(farmId, "feedRecords", "delete", recordId, null);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
}
