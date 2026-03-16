import { getLocalDb } from "../localdb/db";
import { enqueueSyncOperation, generateId } from "../sync/syncEngine";

// ─── Types ──────────────────────────────────────────────────────────

export interface VaccineSchedule {
    id: string;
    fieldId: string;
    fieldName: string;
    vaccineName: string;
    medicine: string;
    dose: number;
    unit: string;
    method: string;
    scheduledDate: string; // ISO date string YYYY-MM-DD
    status: 'scheduled' | 'completed' | 'overdue';
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export type CreateVaccineData = Omit<VaccineSchedule, "id" | "createdAt" | "updatedAt">;
export type UpdateVaccineData = Partial<CreateVaccineData>;

export interface MedicalRecord {
    id: string;
    fieldId: string;
    fieldName: string;
    medicine: string;
    dose: number;
    unit: string;
    administeredDate: string; // ISO date string YYYY-MM-DD
    veterinarian: string;
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export type CreateMedicalData = Omit<MedicalRecord, "id" | "createdAt" | "updatedAt">;
export type UpdateMedicalData = Partial<CreateMedicalData>;

type Unsubscribe = () => void;

// ─── Real-time listeners ────────────────────────────────────────────

export function subscribeToVaccineSchedules(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (records: VaccineSchedule[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: any[] = await db.select(
                `SELECT data FROM vaccination_schedules WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: VaccineSchedule[] = results.map(row => JSON.parse(row.data) as VaccineSchedule);
            records.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());

            onData(records);
        } catch (error: any) {
            const msg = error?.message ?? String(error);
            console.error("[vaccines] Local DB error:", msg);
            if (isActive) onError?.(error);
        }
    };

    fetchLocalData();

    const listener = () => { if (isActive) fetchLocalData(); };
    window.addEventListener('local-data-changed', listener);

    return () => {
        isActive = false;
        window.removeEventListener('local-data-changed', listener);
    };
}

// NOTE: Medical records weren't mapped in phase 1 entities, skipping to just provide mock subscription on memory if missing from db rules.
// But we actually created "vaccination_schedules". 
// Adding mock for subscribeToMedicalRecords or pointing back to Firestore if not included in local schema.
// Since instruction said "vaccines.ts", I will migrate medicines to local sync if there's a table, otherwise keep it firestore. 
// Wait, I did not create `medical_records` in `db.ts`! I will need to use FireStore for it, or we add to db.ts. 
// Adding it to db.ts is safer. Let's add it there and make this fully local-first. Actually, let's keep it in sync. 
// For now, I will add it to the sync engine as well in the next step, but let's implement it here as local-first for consistency.

export function subscribeToMedicalRecords(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (records: MedicalRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();

            // Note: IF table doesn't exist, this throws. Ensure it's caught.
            const results: any[] = await db.select(
                `SELECT data FROM medical_records WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: MedicalRecord[] = results.map(row => JSON.parse(row.data) as MedicalRecord);
            records.sort((a, b) => new Date(b.administeredDate).getTime() - new Date(a.administeredDate).getTime());

            onData(records);
        } catch (error: any) {
            const msg = error?.message ?? String(error);
            console.error("[medical] Local DB error:", msg);
            if (isActive) onError?.(error);
        }
    };

    fetchLocalData();

    const listener = () => { if (isActive) fetchLocalData(); };
    window.addEventListener('local-data-changed', listener);

    return () => {
        isActive = false;
        window.removeEventListener('local-data-changed', listener);
    };
}

// ─── CRUD (Vaccines) ────────────────────────────────────────────────

export async function createVaccineSchedule(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateVaccineData,
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newRecord: VaccineSchedule = { id, ...data, createdAt: now, updatedAt: now };

    await db.execute(
        `INSERT INTO vaccination_schedules (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newRecord), now, now]
    );

    await enqueueSyncOperation(farmId, 'vaccinationSchedules', 'create', id, newRecord);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
    return id;
}

export async function updateVaccineSchedule(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
    data: UpdateVaccineData,
): Promise<void> {
    const db = await getLocalDb();
    const results: any[] = await db.select(
        `SELECT data FROM vaccination_schedules WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [id, farmId]
    );

    if (results.length === 0) throw new Error("Vaccine Schedule not found");

    const existing: VaccineSchedule = JSON.parse(results[0].data);
    const updated: VaccineSchedule = { ...existing, ...data, updatedAt: Date.now() };

    await db.execute(
        `UPDATE vaccination_schedules SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, id, farmId]
    );

    await enqueueSyncOperation(farmId, 'vaccinationSchedules', 'update', id, updated);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

export async function deleteVaccineSchedule(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();
    await db.execute(`UPDATE vaccination_schedules SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`, [now, id, farmId]);
    await enqueueSyncOperation(farmId, 'vaccinationSchedules', 'delete', id, null);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

// ─── CRUD (Medical Records) ─────────────────────────────────────────

export async function createMedicalRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateMedicalData,
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newRecord: MedicalRecord = { id, ...data, createdAt: now, updatedAt: now };

    await db.execute(
        `INSERT INTO medical_records (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newRecord), now, now]
    );

    await enqueueSyncOperation(farmId, 'medicalRecords', 'create', id, newRecord);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
    return id;
}

export async function updateMedicalRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
    data: UpdateMedicalData,
): Promise<void> {
    const db = await getLocalDb();
    const results: any[] = await db.select(
        `SELECT data FROM medical_records WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [id, farmId]
    );

    if (results.length === 0) throw new Error("Medical Record not found");

    const existing: MedicalRecord = JSON.parse(results[0].data);
    const updated: MedicalRecord = { ...existing, ...data, updatedAt: Date.now() };

    await db.execute(
        `UPDATE medical_records SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, id, farmId]
    );

    await enqueueSyncOperation(farmId, 'medicalRecords', 'update', id, updated);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

export async function deleteMedicalRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();
    await db.execute(`UPDATE medical_records SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`, [now, id, farmId]);
    await enqueueSyncOperation(farmId, 'medicalRecords', 'delete', id, null);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}
