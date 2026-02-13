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

// ─── Path helpers ───────────────────────────────────────────────────

function vaccineCollection(userId: string, farmId: string) {
    return collection(db, "users", userId, "farms", farmId, "vaccinationSchedules");
}

function vaccineDoc(userId: string, farmId: string, id: string) {
    return doc(db, "users", userId, "farms", farmId, "vaccinationSchedules", id);
}

function medicalCollection(userId: string, farmId: string) {
    return collection(db, "users", userId, "farms", farmId, "medicalRecords");
}

function medicalDoc(userId: string, farmId: string, id: string) {
    return doc(db, "users", userId, "farms", farmId, "medicalRecords", id);
}

// ─── Real-time listeners ────────────────────────────────────────────

export function subscribeToVaccineSchedules(
    userId: string,
    farmId: string,
    onData: (records: VaccineSchedule[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    const q = query(
        vaccineCollection(userId, farmId),
        orderBy("scheduledDate", "asc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const records: VaccineSchedule[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as VaccineSchedule[];
            onData(records);
        },
        (error) => {
            console.error("[vaccines] Snapshot error:", error.message);
            onError?.(error);
        },
    );
}

export function subscribeToMedicalRecords(
    userId: string,
    farmId: string,
    onData: (records: MedicalRecord[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    const q = query(
        medicalCollection(userId, farmId),
        orderBy("administeredDate", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const records: MedicalRecord[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as MedicalRecord[];
            onData(records);
        },
        (error) => {
            console.error("[medical] Snapshot error:", error.message);
            onError?.(error);
        },
    );
}

// ─── CRUD (Vaccines) ────────────────────────────────────────────────

export async function createVaccineSchedule(
    userId: string,
    farmId: string,
    data: CreateVaccineData,
): Promise<string> {
    const now = Date.now();
    const ref = await addDoc(vaccineCollection(userId, farmId), {
        ...data,
        createdAt: now,
        updatedAt: now,
    });
    return ref.id;
}

export async function updateVaccineSchedule(
    userId: string,
    farmId: string,
    id: string,
    data: UpdateVaccineData,
): Promise<void> {
    await updateDoc(vaccineDoc(userId, farmId, id), {
        ...data,
        updatedAt: Date.now(),
    });
}

export async function deleteVaccineSchedule(
    userId: string,
    farmId: string,
    id: string,
): Promise<void> {
    await deleteDoc(vaccineDoc(userId, farmId, id));
}

// ─── CRUD (Medical Records) ─────────────────────────────────────────

export async function createMedicalRecord(
    userId: string,
    farmId: string,
    data: CreateMedicalData,
): Promise<string> {
    const now = Date.now();
    const ref = await addDoc(medicalCollection(userId, farmId), {
        ...data,
        createdAt: now,
        updatedAt: now,
    });
    return ref.id;
}

export async function updateMedicalRecord(
    userId: string,
    farmId: string,
    id: string,
    data: UpdateMedicalData,
): Promise<void> {
    await updateDoc(medicalDoc(userId, farmId, id), {
        ...data,
        updatedAt: Date.now(),
    });
}

export async function deleteMedicalRecord(
    userId: string,
    farmId: string,
    id: string,
): Promise<void> {
    await deleteDoc(medicalDoc(userId, farmId, id));
}
