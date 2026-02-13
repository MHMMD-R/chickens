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

export interface SaleRecord {
    id: string;
    fieldId?: string;
    fieldName?: string; // Optional snapshot of field name
    date: string; // YYYY-MM-DD
    customerName: string;
    customerPhone?: string;
    quantity: number; // Number of chickens
    totalWeightKg: number;
    pricePerKg: number;
    totalAmount: number;
    paymentMethod: 'cash' | 'transfer' | 'credit'; // نقدي / تحويل / مؤجل
    invoiceNumber?: string;
    receiptNumber?: string;
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export type CreateSaleData = Omit<SaleRecord, "id" | "createdAt" | "updatedAt">;
export type UpdateSaleData = Partial<CreateSaleData>;

// ─── Path helpers ───────────────────────────────────────────────────
// Path: users/{userId}/farms/{farmId}/sales/{saleId}

function salesCollection(userId: string, farmId: string) {
    return collection(db, "users", userId, "farms", farmId, "sales");
}

function saleDoc(userId: string, farmId: string, saleId: string) {
    return doc(db, "users", userId, "farms", farmId, "sales", saleId);
}

// ─── Real-time Subscription ─────────────────────────────────────────

export function subscribeToSales(
    userId: string,
    farmId: string,
    onData: (sales: SaleRecord[]) => void,
    onError?: (error: Error) => void
): Unsubscribe {
    const q = query(salesCollection(userId, farmId), orderBy("date", "desc"));

    return onSnapshot(
        q,
        (snapshot) => {
            const sales: SaleRecord[] = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
            })) as SaleRecord[];
            onData(sales);
        },
        (error) => {
            console.error("Error fetching sales:", error);
            if (onError) onError(error);
        }
    );
}

// ─── CRUD Operations ────────────────────────────────────────────────

export async function createSale(
    userId: string,
    farmId: string,
    data: CreateSaleData
): Promise<string> {
    const docRef = await addDoc(salesCollection(userId, farmId), {
        ...data,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    });
    return docRef.id;
}

export async function updateSale(
    userId: string,
    farmId: string,
    saleId: string,
    data: UpdateSaleData
): Promise<void> {
    await updateDoc(saleDoc(userId, farmId, saleId), {
        ...data,
        updatedAt: Date.now(),
    });
}

export async function deleteSale(
    userId: string,
    farmId: string,
    saleId: string
): Promise<void> {
    await deleteDoc(saleDoc(userId, farmId, saleId));
}
