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
import type { Field, CreateFieldData, UpdateFieldData } from "./types";
export type { Field };

// ─── Path helpers ───────────────────────────────────────────────────
// Path: users/{userId}/farms/{farmId}/fields/{fieldId}

function fieldsCollection(userId: string, farmId: string) {
    return collection(db, "users", userId, "farms", farmId, "fields");
}

function fieldDoc(userId: string, farmId: string, fieldId: string) {
    return doc(db, "users", userId, "farms", farmId, "fields", fieldId);
}

// ─── Real-time listener ─────────────────────────────────────────────

/**
 * Subscribe to all fields for a user/farm.
 * Returns an unsubscribe function.
 *
 * Firestore serves cached data when offline and syncs
 * automatically when the connection resumes.
 */
export function subscribeToFields(
    userId: string,
    farmId: string,
    onData: (fields: Field[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    const q = query(
        fieldsCollection(userId, farmId),
        orderBy("createdAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const fields: Field[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
            })) as Field[];
            onData(fields);
        },
        (error) => {
            console.error("[fields] Snapshot error:", error.message);
            onError?.(error);
        },
    );
}

// ─── CRUD ───────────────────────────────────────────────────────────

/**
 * Create a new field document.
 * Works offline — writes are queued in IndexedDB and synced later.
 */
export async function createField(
    userId: string,
    farmId: string,
    data: CreateFieldData,
): Promise<string> {
    try {
        const now = Date.now();
        const ref = await addDoc(fieldsCollection(userId, farmId), {
            ...data,
            createdAt: now,
            updatedAt: now,
        });
        console.log("[fields] Created:", ref.id);
        return ref.id;
    } catch (error: any) {
        console.error("[fields] Create failed:", error.message);
        throw error;
    }
}

/**
 * Update an existing field document (partial merge).
 */
export async function updateField(
    userId: string,
    farmId: string,
    fieldId: string,
    data: UpdateFieldData,
): Promise<void> {
    try {
        await updateDoc(fieldDoc(userId, farmId, fieldId), {
            ...data,
            updatedAt: Date.now(),
        });
        console.log("[fields] Updated:", fieldId);
    } catch (error: any) {
        console.error("[fields] Update failed:", error.message);
        throw error;
    }
}

/**
 * Delete a field document.
 */
export async function deleteField(
    userId: string,
    farmId: string,
    fieldId: string,
): Promise<void> {
    try {
        await deleteDoc(fieldDoc(userId, farmId, fieldId));
        console.log("[fields] Deleted:", fieldId);
    } catch (error: any) {
        console.error("[fields] Delete failed:", error.message);
        throw error;
    }
}
