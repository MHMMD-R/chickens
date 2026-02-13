import {
    collection,
    doc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    orderBy,
    onSnapshot,
    type Unsubscribe,
} from "firebase/firestore";
import { db } from "../../config/firebase";

// ─── Types ──────────────────────────────────────────────────────────

export interface FeedRecord {
    id: string;
    fieldName: string;
    todayKg: number;
    yesterdayKg: number;
    date: string; // ISO date string YYYY-MM-DD
    createdAt: number;
    updatedAt: number;
}

export type CreateFeedData = Omit<FeedRecord, "id" | "createdAt" | "updatedAt">;
export type UpdateFeedData = Partial<CreateFeedData>;

// ─── Path helpers ───────────────────────────────────────────────────
// Path: users/{userId}/farms/{farmId}/feedRecords/{recordId}

function feedCollection(userId: string, farmId: string) {
    return collection(db, "users", userId, "farms", farmId, "feedRecords");
}

function feedDoc(userId: string, farmId: string, recordId: string) {
    return doc(db, "users", userId, "farms", farmId, "feedRecords", recordId);
}

// ─── Real-time listener ─────────────────────────────────────────────

export function subscribeToFeedRecords(
    userId: string,
    farmId: string,
    onData: (records: FeedRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    const q = query(
        feedCollection(userId, farmId),
        orderBy("createdAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const records: FeedRecord[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as FeedRecord[];
            onData(records);
        },
        (error) => {
            console.error("[feed] Snapshot error:", error.message);
            onError?.(error);
        },
    );
}

// ─── CRUD ───────────────────────────────────────────────────────────

export async function createFeedRecord(
    userId: string,
    farmId: string,
    data: CreateFeedData,
): Promise<string> {
    const now = Date.now();
    const ref = await addDoc(feedCollection(userId, farmId), {
        ...data,
        createdAt: now,
        updatedAt: now,
    });
    return ref.id;
}

export async function updateFeedRecord(
    userId: string,
    farmId: string,
    recordId: string,
    data: UpdateFeedData,
): Promise<void> {
    await updateDoc(feedDoc(userId, farmId, recordId), {
        ...data,
        updatedAt: Date.now(),
    });
}

export async function deleteFeedRecord(
    userId: string,
    farmId: string,
    recordId: string,
): Promise<void> {
    await deleteDoc(feedDoc(userId, farmId, recordId));
}
