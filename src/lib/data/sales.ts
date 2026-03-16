import { getLocalDb } from "../localdb/db";
import { enqueueSyncOperation, generateId } from "../sync/syncEngine";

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


// ─── Real-time Subscription ─────────────────────────────────────────

type Unsubscribe = () => void;

export function subscribeToSales(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (sales: SaleRecord[]) => void,
    onError?: (error: Error) => void
): Unsubscribe {
    let isActive = true;

    const fetchLocalData = async () => {
        try {
            const db = await getLocalDb();
            const results: any[] = await db.select(
                `SELECT data FROM sales WHERE farm_id = $1 AND deleted = 0`,
                [farmId]
            );

            if (!isActive) return;

            const records: SaleRecord[] = results.map(row => JSON.parse(row.data) as SaleRecord);
            records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            onData(records);
        } catch (error: any) {
            console.error("[sales] Local DB error:", error.message);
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

export async function createSale(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateSaleData
): Promise<string> {
    const db = await getLocalDb();
    const id = generateId();
    const now = Date.now();

    const newRecord: SaleRecord = {
        id,
        ...data,
        createdAt: now,
        updatedAt: now,
    };

    await db.execute(
        `INSERT INTO sales (id, farm_id, data, created_at, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, 0)`,
        [id, farmId, JSON.stringify(newRecord), now, now]
    );

    await enqueueSyncOperation(farmId, 'sales', 'create', id, newRecord);
    window.dispatchEvent(new CustomEvent('local-data-changed'));

    return id;
}

export async function updateSale(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    saleId: string,
    data: UpdateSaleData
): Promise<void> {
    const db = await getLocalDb();
    const results: any[] = await db.select(
        `SELECT data FROM sales WHERE id = $1 AND farm_id = $2 AND deleted = 0`,
        [saleId, farmId]
    );

    if (results.length === 0) throw new Error("Sale not found locally");

    const existing: SaleRecord = JSON.parse(results[0].data);
    const updated: SaleRecord = {
        ...existing,
        ...data,
        updatedAt: Date.now(),
    };

    await db.execute(
        `UPDATE sales SET data = ?1, updated_at = ?2 WHERE id = ?3 AND farm_id = ?4`,
        [JSON.stringify(updated), updated.updatedAt, saleId, farmId]
    );

    await enqueueSyncOperation(farmId, 'sales', 'update', saleId, updated);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}

export async function deleteSale(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    saleId: string
): Promise<void> {
    const db = await getLocalDb();
    const now = Date.now();

    await db.execute(
        `UPDATE sales SET deleted = 1, updated_at = ?1 WHERE id = ?2 AND farm_id = ?3`,
        [now, saleId, farmId]
    );

    await enqueueSyncOperation(farmId, 'sales', 'delete', saleId, null);
    window.dispatchEvent(new CustomEvent('local-data-changed'));
}
