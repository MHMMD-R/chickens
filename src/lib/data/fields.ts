import { getLocalDb } from "../localdb/db";
import { enqueueSyncOperation, generateId } from "../sync/syncEngine";
import type { Field, CreateFieldData, UpdateFieldData } from "./types";

export type { Field, CreateFieldData, UpdateFieldData };

type Unsubscribe = () => void;

export function subscribeToFields(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (fields: Field[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: Array<{ data: string }> = await db.select(
                `SELECT data FROM fields WHERE farm_id = $1 AND deleted = 0`,
                [farmId],
            );

            if (!isActive) return;

            const fields = results
                .map((row) => JSON.parse(row.data) as Field)
                .sort((a, b) => b.createdAt - a.createdAt);

            onData(fields);
        } catch (error: any) {
            console.error("[fields] Local DB error:", error?.message || error);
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

export async function createField(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateFieldData,
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newField: Field = {
        id,
        ...data,
        createdAt: now,
        updatedAt: now,
    };

    await db.execute(
        `INSERT INTO fields (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newField), now, now],
    );

    await enqueueSyncOperation(farmId, "fields", "create", id, newField);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
    return id;
}

export async function updateField(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    fieldId: string,
    data: UpdateFieldData,
): Promise<void> {
    const db = await getLocalDb();
    const results: Array<{ data: string }> = await db.select(
        `SELECT data FROM fields WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [fieldId, farmId],
    );

    if (results.length === 0) {
        throw new Error("Field not found locally");
    }

    const existing = JSON.parse(results[0].data) as Field;
    const updated: Field = {
        ...existing,
        ...data,
        updatedAt: Date.now(),
    };

    await db.execute(
        `UPDATE fields SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, fieldId, farmId],
    );

    await enqueueSyncOperation(farmId, "fields", "update", fieldId, updated);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
}

export async function deleteField(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    fieldId: string,
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();

    await db.execute(
        `UPDATE fields SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`,
        [now, fieldId, farmId],
    );

    await enqueueSyncOperation(farmId, "fields", "delete", fieldId, null);
    window.dispatchEvent(new CustomEvent("local-data-changed"));
}
