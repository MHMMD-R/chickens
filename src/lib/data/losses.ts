/**
 * Losses Management Data Layer
 * SQLite CRUD + real-time subscriptions for chicken death records
 */

import { getLocalDb } from "../localdb/db";
import { enqueueSyncOperation, generateId } from "../sync/syncEngine";

// ─── Types ──────────────────────────────────────────────────────────

export interface LossRecord {
    id: string;
    date: string; // ISO date string YYYY-MM-DD
    fieldId: string;
    fieldName: string;
    cycleId: string;
    cycleName: string;
    deathsCount: number;
    liveBirdsStartOfDay: number;
    causeCategory: CauseCategory;
    causeDetails: string;
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export type CauseCategory =
    | "مرض"
    | "حرارة"
    | "اختناق"
    | "إصابة"
    | "مجهول"
    | "أخرى";

export const CAUSE_CATEGORIES: CauseCategory[] = [
    "مرض",
    "حرارة",
    "اختناق",
    "إصابة",
    "مجهول",
    "أخرى",
];

export type CreateLossRecordData = Omit<LossRecord, "id" | "createdAt" | "updatedAt">;
export type UpdateLossRecordData = Partial<CreateLossRecordData>;

export interface CycleLossSummary {
    cycleId: string;
    cycleName: string;
    totalDeaths: number;
    initialBirds: number;
    remainingBirds: number;
    cycleMortalityPercent: number;
    dailyRecords: LossRecord[];
}

export interface CauseDistribution {
    cause: CauseCategory;
    count: number;
    percentage: number;
}

export interface FieldMortalitySummary {
    fieldId: string;
    fieldName: string;
    totalDeaths: number;
    mortalityPercent: number;
}

// ─── Real-time listeners ────────────────────────────────────────────

type Unsubscribe = () => void;

/**
 * Subscribe to all loss records for a farm
 */
export function subscribeToLossRecords(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (records: LossRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: any[] = await db.select(
                `SELECT data FROM loss_records WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: LossRecord[] = results.map(row => JSON.parse(row.data) as LossRecord);
            // order by date desc
            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            onData(records);
        } catch (error: any) {
            const msg = error?.message ?? String(error);
            console.error("[losses] Local DB error:", msg);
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

/**
 * Subscribe to loss records filtered by cycle
 */
export function subscribeToLossRecordsByCycle(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    cycleId: string,
    onData: (records: LossRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: any[] = await db.select(
                `SELECT data FROM loss_records WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: LossRecord[] = results
                .map(row => JSON.parse(row.data) as LossRecord)
                .filter(r => r.cycleId === cycleId);

            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            onData(records);
        } catch (error: any) {
            const msg = error?.message ?? String(error);
            console.error("[losses] Local DB error:", msg);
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

/**
 * Subscribe to loss records filtered by field
 */
export function subscribeToLossRecordsByField(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    fieldId: string,
    onData: (records: LossRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: any[] = await db.select(
                `SELECT data FROM loss_records WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: LossRecord[] = results
                .map(row => JSON.parse(row.data) as LossRecord)
                .filter(r => r.fieldId === fieldId);

            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            onData(records);
        } catch (error: any) {
            const msg = error?.message ?? String(error);
            console.error("[losses] Local DB error:", msg);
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

// ─── CRUD Operations ────────────────────────────────────────────────

/**
 * Create a new loss record
 */
export async function createLossRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateLossRecordData,
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newRecord: LossRecord = {
        id,
        ...data,
        createdAt: now,
        updatedAt: now,
    };

    await db.execute(
        `INSERT INTO loss_records (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newRecord), now, now]
    );

    await enqueueSyncOperation(farmId, 'lossRecords', 'create', id, newRecord);
    window.dispatchEvent(new CustomEvent('local-data-changed'));

    return id;
}

/**
 * Update an existing loss record
 */
export async function updateLossRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
    data: UpdateLossRecordData,
): Promise<void> {
    const db = await getLocalDb();
    const results: any[] = await db.select(
        `SELECT data FROM loss_records WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [id, farmId]
    );

    if (results.length === 0) throw new Error("LossRecord not found locally");

    const existing: LossRecord = JSON.parse(results[0].data);
    const updated: LossRecord = {
        ...existing,
        ...data,
        updatedAt: Date.now(),
    };

    await db.execute(
        `UPDATE loss_records SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, id, farmId]
    );

    await enqueueSyncOperation(farmId, 'lossRecords', 'update', id, updated);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

/**
 * Delete a loss record
 */
export async function deleteLossRecord(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();

    await db.execute(
        `UPDATE loss_records SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`,
        [now, id, farmId]
    );

    await enqueueSyncOperation(farmId, 'lossRecords', 'delete', id, null);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

// ─── Calculations ───────────────────────────────────────────────────

export function calculateDailyMortalityPercent(
    deathsCount: number,
    liveBirdsStartOfDay: number,
): number {
    if (liveBirdsStartOfDay <= 0) return 0;
    return (deathsCount / liveBirdsStartOfDay) * 100;
}

export function calculateCycleMortalityPercent(
    sumDeathsInCycle: number,
    initialBirdsInCycle: number,
): number {
    if (initialBirdsInCycle <= 0) return 0;
    return (sumDeathsInCycle / initialBirdsInCycle) * 100;
}

export function calculateRemainingBirds(
    initialBirdsInCycle: number,
    sumDeathsInCycle: number,
): number {
    return Math.max(0, initialBirdsInCycle - sumDeathsInCycle);
}

// ─── Analysis & Reports ─────────────────────────────────────────────

export function getCycleLossSummary(
    cycleId: string,
    cycleName: string,
    records: LossRecord[],
    initialBirds: number,
): CycleLossSummary {
    const cycleRecords = records.filter((r) => r.cycleId === cycleId);
    const totalDeaths = cycleRecords.reduce((sum, r) => sum + r.deathsCount, 0);

    return {
        cycleId,
        cycleName,
        totalDeaths,
        initialBirds,
        remainingBirds: calculateRemainingBirds(initialBirds, totalDeaths),
        cycleMortalityPercent: calculateCycleMortalityPercent(totalDeaths, initialBirds),
        dailyRecords: cycleRecords.sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
        ),
    };
}

export function getCauseDistribution(records: LossRecord[]): CauseDistribution[] {
    const total = records.reduce((sum, r) => sum + r.deathsCount, 0);
    if (total === 0) return [];

    const causeMap = new Map<CauseCategory, number>();

    records.forEach((record) => {
        const current = causeMap.get(record.causeCategory) || 0;
        causeMap.set(record.causeCategory, current + record.deathsCount);
    });

    return Array.from(causeMap.entries())
        .map(([cause, count]) => ({
            cause,
            count,
            percentage: (count / total) * 100,
        }))
        .sort((a, b) => b.count - a.count);
}

export function getFieldMortalitySummary(
    records: LossRecord[],
    fields: { id: string; name: string; birds: number }[],
): FieldMortalitySummary[] {
    const fieldMap = new Map<string, { name: string; deaths: number; initialBirds: number }>();

    fields.forEach((field) => {
        fieldMap.set(field.id, {
            name: field.name,
            deaths: 0,
            initialBirds: field.birds,
        });
    });

    records.forEach((record) => {
        const current = fieldMap.get(record.fieldId);
        if (current) {
            current.deaths += record.deathsCount;
        }
    });

    return Array.from(fieldMap.entries())
        .map(([fieldId, data]) => ({
            fieldId,
            fieldName: data.name,
            totalDeaths: data.deaths,
            mortalityPercent: calculateCycleMortalityPercent(data.deaths, data.initialBirds),
        }))
        .sort((a, b) => b.mortalityPercent - a.mortalityPercent);
}

export function isHighMortalityDay(
    record: LossRecord,
    thresholdPercent: number = 1.5,
): boolean {
    const dailyPercent = calculateDailyMortalityPercent(
        record.deathsCount,
        record.liveBirdsStartOfDay,
    );
    return dailyPercent > thresholdPercent;
}

export function getDailyTrendData(records: LossRecord[]): {
    date: string;
    deaths: number;
    mortalityPercent: number;
}[] {
    const sorted = [...records].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    return sorted.map((r) => ({
        date: r.date,
        deaths: r.deathsCount,
        mortalityPercent: calculateDailyMortalityPercent(
            r.deathsCount,
            r.liveBirdsStartOfDay,
        ),
    }));
}

export function exportRecordsToCSV(records: LossRecord[]): string {
    const headers = [
        "التاريخ",
        "الحقل",
        "الدورة",
        "عدد النافق",
        "الطيور الحية بداية اليوم",
        "نسبة النفوق اليومية",
        "سبب النافق",
        "تفاصيل السبب",
        "ملاحظات",
    ];

    const rows = records.map((r) => [
        r.date,
        r.fieldName,
        r.cycleName,
        r.deathsCount,
        r.liveBirdsStartOfDay,
        calculateDailyMortalityPercent(r.deathsCount, r.liveBirdsStartOfDay).toFixed(2) + "%",
        r.causeCategory,
        r.causeDetails,
        r.notes || "",
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

// ─── Validation ─────────────────────────────────────────────────────

export interface ValidationError {
    field: string;
    message: string;
}

export function validateLossRecord(data: Partial<CreateLossRecordData>): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!data.date) {
        errors.push({ field: "date", message: "التاريخ مطلوب" });
    }

    if (!data.fieldId) {
        errors.push({ field: "fieldId", message: "الحقل مطلوب" });
    }

    if (!data.cycleId) {
        errors.push({ field: "cycleId", message: "الدورة مطلوبة" });
    }

    if (data.deathsCount === undefined || data.deathsCount === null) {
        errors.push({ field: "deathsCount", message: "عدد النافق مطلوب" });
    } else if (data.deathsCount < 0) {
        errors.push({ field: "deathsCount", message: "عدد النافق يجب أن يكون 0 أو أكبر" });
    }

    if (data.liveBirdsStartOfDay === undefined || data.liveBirdsStartOfDay === null) {
        errors.push({ field: "liveBirdsStartOfDay", message: "عدد الطيور الحية مطلوب" });
    } else if (data.liveBirdsStartOfDay < 0) {
        errors.push({ field: "liveBirdsStartOfDay", message: "عدد الطيور يجب أن يكون 0 أو أكبر" });
    }

    if (!data.causeCategory) {
        errors.push({ field: "causeCategory", message: "سبب النافق مطلوب" });
    }

    return errors;
}
