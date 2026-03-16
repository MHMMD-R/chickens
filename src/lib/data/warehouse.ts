/**
 * Warehouse Management Data Layer
 * Inventory tracking with atomic stock movements using Firestore transactions
 */

import {
    collection,
    doc,
    addDoc,
    query,
    orderBy,
    where,
    onSnapshot,
    type Unsubscribe,
    runTransaction,
} from "firebase/firestore";
import { db } from "../../config/firebase";

const FIRESTORE_SYNC_ENABLED = import.meta.env.VITE_ENABLE_FIRESTORE_SYNC === "true";

// ─── Types ──────────────────────────────────────────────────────────

export type InventoryItemType = "feed" | "medicine";
export type InventoryStatus = "normal" | "low" | "critical";
export type MovementType = "in" | "out" | "adjustment";

export interface InventoryItem {
    id: string;
    type: InventoryItemType;
    name: string;
    unit: string; // kg, liter, piece, box, etc.
    quantity: number;
    minThreshold: number;
    location: string; // warehouse location/zone
    status: InventoryStatus;
    notes?: string;
    createdAt: number;
    updatedAt: number;
}

export interface StockMovement {
    id: string;
    itemId: string;
    itemName: string;
    itemType: InventoryItemType;
    movementType: MovementType;
    quantityDelta: number; // positive for in/adjustment up, negative for out/adjustment down
    quantityBefore: number;
    quantityAfter: number;
    fromLocation: string;
    toDestination?: string;
    fieldId?: string;
    fieldName?: string;
    cycleId?: string;
    cycleName?: string;
    operator: string;
    notes?: string;
    createdAt: number;
}

export type CreateInventoryItemData = Omit<InventoryItem, "id" | "createdAt" | "updatedAt" | "status">;
export type UpdateInventoryItemData = Partial<Omit<InventoryItem, "id" | "createdAt" | "updatedAt" | "status" | "quantity">>;

export interface InventoryAlert {
    itemId: string;
    itemName: string;
    itemType: InventoryItemType;
    quantity: number;
    minThreshold: number;
    location: string;
    status: InventoryStatus;
    severity: number; // for sorting: critical = 2, low = 1
}

export interface StockMovementParams {
    itemId: string;
    movementType: MovementType;
    quantityDelta: number; // always positive value, sign determined by movementType
    toDestination?: string;
    fieldId?: string;
    fieldName?: string;
    cycleId?: string;
    cycleName?: string;
    operator: string;
    notes?: string;
}

// ─── Path helpers ───────────────────────────────────────────────────

function inventoryCollection(_userId: string, farmId: string) {
    return collection(db, "farms", farmId, "inventoryItems");
}

function inventoryDoc(_userId: string, farmId: string, itemId: string) {
    return doc(db, "farms", farmId, "inventoryItems", itemId);
}

function movementsCollection(_userId: string, farmId: string) {
    return collection(db, "farms", farmId, "stockMovements");
}

// ─── Status Calculation ─────────────────────────────────────────────

/**
 * Calculate inventory status based on quantity and threshold
 * - critical: quantity <= minThreshold * 0.5
 * - low: quantity <= minThreshold
 * - normal: otherwise
 */
export function calculateInventoryStatus(quantity: number, minThreshold: number): InventoryStatus {
    if (quantity <= minThreshold * 0.5) return "critical";
    if (quantity <= minThreshold) return "low";
    return "normal";
}

// ─── Real-time listeners ────────────────────────────────────────────

/**
 * Subscribe to all inventory items for a farm
 */
export function subscribeToInventoryItems(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (items: InventoryItem[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        inventoryCollection(_userId, farmId),
        orderBy("updatedAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const items: InventoryItem[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as InventoryItem[];
            onData(items);
        },
        (error) => {
            console.error("[warehouse] Inventory snapshot error:", error.message);
            onError?.(error);
        },
    );
}

/**
 * Subscribe to inventory items filtered by type
 */
export function subscribeToInventoryItemsByType(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    type: InventoryItemType,
    onData: (items: InventoryItem[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        inventoryCollection(_userId, farmId),
        where("type", "==", type),
        orderBy("updatedAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const items: InventoryItem[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as InventoryItem[];
            onData(items);
        },
        (error) => {
            console.error("[warehouse] Type filter snapshot error:", error.message);
            onError?.(error);
        },
    );
}

/**
 * Subscribe to stock movements for a farm
 */
export function subscribeToStockMovements(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (movements: StockMovement[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        movementsCollection(_userId, farmId),
        orderBy("createdAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const movements: StockMovement[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as StockMovement[];
            onData(movements);
        },
        (error) => {
            console.error("[warehouse] Movements snapshot error:", error.message);
            onError?.(error);
        },
    );
}

/**
 * Subscribe to stock movements filtered by item
 */
export function subscribeToStockMovementsByItem(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    itemId: string,
    onData: (movements: StockMovement[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        movementsCollection(_userId, farmId),
        where("itemId", "==", itemId),
        orderBy("createdAt", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const movements: StockMovement[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as StockMovement[];
            onData(movements);
        },
        (error) => {
            console.error("[warehouse] Item movements snapshot error:", error.message);
            onError?.(error);
        },
    );
}

// ─── CRUD Operations ────────────────────────────────────────────────

/**
 * Create a new inventory item
 */
export async function createInventoryItem(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateInventoryItemData,
): Promise<string> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Warehouse writes are not supported yet.");
    }

    const now = Date.now();
    const status = calculateInventoryStatus(data.quantity, data.minThreshold);

    const ref = await addDoc(inventoryCollection(_userId, farmId), {
        ...data,
        status,
        createdAt: now,
        updatedAt: now,
    });

    // Create initial movement log for the opening stock
    await addDoc(movementsCollection(_userId, farmId), {
        itemId: ref.id,
        itemName: data.name,
        itemType: data.type,
        movementType: "in",
        quantityDelta: data.quantity,
        quantityBefore: 0,
        quantityAfter: data.quantity,
        fromLocation: data.location,
        toDestination: "افتتاح مخزون",
        operator: "النظام",
        notes: "افتتاح مخزون أولي",
        createdAt: now,
    });

    return ref.id;
}

/**
 * Update inventory item details (does not change quantity)
 */
export async function updateInventoryItem(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    itemId: string,
    data: UpdateInventoryItemData,
): Promise<void> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Warehouse writes are not supported yet.");
    }

    const itemRef = inventoryDoc(_userId, farmId, itemId);

    await runTransaction(db, async (transaction) => {
        const itemDoc = await transaction.get(itemRef);
        if (!itemDoc.exists()) {
            throw new Error("Item not found");
        }

        const currentData = itemDoc.data() as InventoryItem;
        const newMinThreshold = data.minThreshold ?? currentData.minThreshold;
        const newStatus = calculateInventoryStatus(currentData.quantity, newMinThreshold);

        transaction.update(itemRef, {
            ...data,
            status: newStatus,
            updatedAt: Date.now(),
        });
    });
}

/**
 * Apply a stock movement atomically using Firestore transaction
 * This prevents race conditions and ensures negative stock is impossible
 */
export async function applyStockMovement(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    params: StockMovementParams,
): Promise<{ movementId: string; newQuantity: number }> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Warehouse writes are not supported yet.");
    }

    const itemRef = inventoryDoc(_userId, farmId, params.itemId);

    return runTransaction(db, async (transaction) => {
        const itemDoc = await transaction.get(itemRef);
        if (!itemDoc.exists()) {
            throw new Error("العنصر غير موجود");
        }

        const item = itemDoc.data() as InventoryItem;
        const quantityBefore = item.quantity;

        // Calculate quantity change based on movement type
        let quantityChange: number;
        switch (params.movementType) {
            case "in":
                quantityChange = Math.abs(params.quantityDelta);
                break;
            case "out":
                quantityChange = -Math.abs(params.quantityDelta);
                break;
            case "adjustment":
                // For adjustment, quantityDelta is the target difference (can be positive or negative)
                quantityChange = params.quantityDelta;
                break;
            default:
                throw new Error("نوع الحركة غير صالح");
        }

        const quantityAfter = quantityBefore + quantityChange;

        // Validate: prevent negative stock
        if (quantityAfter < 0) {
            throw new Error("لا يمكن تنفيذ العملية: المخزون غير كافٍ");
        }

        // Calculate new status
        const newStatus = calculateInventoryStatus(quantityAfter, item.minThreshold);

        // Update inventory item
        transaction.update(itemRef, {
            quantity: quantityAfter,
            status: newStatus,
            updatedAt: Date.now(),
        });

        // Create movement log
        const movementRef = doc(movementsCollection(_userId, farmId));
        transaction.set(movementRef, {
            itemId: params.itemId,
            itemName: item.name,
            itemType: item.type,
            movementType: params.movementType,
            quantityDelta: quantityChange,
            quantityBefore,
            quantityAfter,
            fromLocation: item.location,
            toDestination: params.toDestination,
            fieldId: params.fieldId,
            fieldName: params.fieldName,
            cycleId: params.cycleId,
            cycleName: params.cycleName,
            operator: params.operator,
            notes: params.notes,
            createdAt: Date.now(),
        });

        return { movementId: movementRef.id, newQuantity: quantityAfter };
    });
}

/**
 * Delete an inventory item
 * By default, blocks deletion if quantity > 0
 */
export async function deleteInventoryItem(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    itemId: string,
    force: boolean = false,
): Promise<void> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Warehouse writes are not supported yet.");
    }

    const itemRef = inventoryDoc(_userId, farmId, itemId);

    await runTransaction(db, async (transaction) => {
        const itemDoc = await transaction.get(itemRef);
        if (!itemDoc.exists()) {
            throw new Error("Item not found");
        }

        const item = itemDoc.data() as InventoryItem;

        if (item.quantity > 0 && !force) {
            throw new Error("لا يمكن حذف عنصر له مخزون متبقي. استخدم خيار القوة أو أخرج المخزون أولاً.");
        }

        // Log the deletion as a movement
        if (item.quantity > 0) {
            const movementRef = doc(movementsCollection(_userId, farmId));
            transaction.set(movementRef, {
                itemId,
                itemName: item.name,
                itemType: item.type,
                movementType: "out",
                quantityDelta: -item.quantity,
                quantityBefore: item.quantity,
                quantityAfter: 0,
                fromLocation: item.location,
                toDestination: "حذف العنصر",
                operator: "النظام",
                notes: "حذف العنصر مع المخزون المتبقي",
                createdAt: Date.now(),
            });
        }

        transaction.delete(itemRef);
    });
}

// ─── Alert Helpers ──────────────────────────────────────────────────

/**
 * Compute inventory alerts based on current stock levels
 */
export function computeInventoryAlerts(items: InventoryItem[]): InventoryAlert[] {
    return items
        .filter((item) => item.status === "low" || item.status === "critical")
        .map((item) => ({
            itemId: item.id,
            itemName: item.name,
            itemType: item.type,
            quantity: item.quantity,
            minThreshold: item.minThreshold,
            location: item.location,
            status: item.status,
            severity: item.status === "critical" ? 2 : 1,
        }))
        .sort((a, b) => {
            // Sort by severity (critical first), then by quantity ascending
            if (b.severity !== a.severity) return b.severity - a.severity;
            return a.quantity - b.quantity;
        });
}

// ─── Summary Helpers ────────────────────────────────────────────────

export interface InventorySummary {
    totalFeed: number;
    totalMedicine: number;
    feedItems: number;
    medicineItems: number;
    criticalItems: number;
    lowItems: number;
    normalItems: number;
}

/**
 * Get inventory summary statistics
 */
export function getInventorySummary(items: InventoryItem[]): InventorySummary {
    const feedItems = items.filter((i) => i.type === "feed");
    const medicineItems = items.filter((i) => i.type === "medicine");

    return {
        totalFeed: feedItems.reduce((sum, i) => sum + i.quantity, 0),
        totalMedicine: medicineItems.reduce((sum, i) => sum + i.quantity, 0),
        feedItems: feedItems.length,
        medicineItems: medicineItems.length,
        criticalItems: items.filter((i) => i.status === "critical").length,
        lowItems: items.filter((i) => i.status === "low").length,
        normalItems: items.filter((i) => i.status === "normal").length,
    };
}

/**
 * Get today's movement count
 */
export function getTodaysMovementsCount(movements: StockMovement[]): number {
    const today = new Date().toISOString().slice(0, 10);
    return movements.filter((m) => {
        const movementDate = new Date(m.createdAt).toISOString().slice(0, 10);
        return movementDate === today;
    }).length;
}

// ─── Export Functions ───────────────────────────────────────────────

/**
 * Export inventory to CSV
 */
export function exportInventoryToCSV(items: InventoryItem[]): string {
    const headers = [
        "النوع",
        "الاسم",
        "الوحدة",
        "الكمية",
        "الحد الأدنى",
        "الموقع",
        "الحالة",
    ];

    const typeLabels: Record<InventoryItemType, string> = {
        feed: "علف",
        medicine: "دواء",
    };

    const statusLabels: Record<InventoryStatus, string> = {
        normal: "طبيعي",
        low: "منخفض",
        critical: "حرج",
    };

    const rows = items.map((i) => [
        typeLabels[i.type],
        i.name,
        i.unit,
        i.quantity,
        i.minThreshold,
        i.location,
        statusLabels[i.status],
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/**
 * Export stock movements to CSV
 */
export function exportMovementsToCSV(movements: StockMovement[]): string {
    const headers = [
        "التاريخ",
        "العنصر",
        "النوع",
        "نوع الحركة",
        "التغيير",
        "قبل",
        "بعد",
        "الوجهة",
        "الحقل",
        "الدورة",
        "المسؤول",
        "ملاحظات",
    ];

    const movementLabels: Record<MovementType, string> = {
        in: "وارد",
        out: "صادر",
        adjustment: "تسوية",
    };

    const rows = movements.map((m) => [
        new Date(m.createdAt).toLocaleString("ar-IQ"),
        m.itemName,
        m.itemType === "feed" ? "علف" : "دواء",
        movementLabels[m.movementType],
        m.quantityDelta,
        m.quantityBefore,
        m.quantityAfter,
        m.toDestination || "-",
        m.fieldName || "-",
        m.cycleName || "-",
        m.operator,
        m.notes || "-",
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

// ─── Validation ─────────────────────────────────────────────────────

export interface ValidationError {
    field: string;
    message: string;
}

/**
 * Validate inventory item data
 */
export function validateInventoryItem(data: Partial<CreateInventoryItemData>): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!data.type || (data.type !== "feed" && data.type !== "medicine")) {
        errors.push({ field: "type", message: "نوع العنصر مطلوب (علف أو دواء)" });
    }

    if (!data.name || data.name.trim() === "") {
        errors.push({ field: "name", message: "اسم العنصر مطلوب" });
    }

    if (!data.unit || data.unit.trim() === "") {
        errors.push({ field: "unit", message: "وحدة القياس مطلوبة" });
    }

    if (data.quantity === undefined || data.quantity === null || data.quantity < 0) {
        errors.push({ field: "quantity", message: "الكمية يجب أن تكون 0 أو أكبر" });
    }

    if (data.minThreshold === undefined || data.minThreshold === null || data.minThreshold < 0) {
        errors.push({ field: "minThreshold", message: "الحد الأدنى يجب أن يكون 0 أو أكبر" });
    }

    if (!data.location || data.location.trim() === "") {
        errors.push({ field: "location", message: "موقع التخزين مطلوب" });
    }

    return errors;
}

/**
 * Validate stock movement parameters
 */
export function validateStockMovement(params: Partial<StockMovementParams>): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!params.itemId) {
        errors.push({ field: "itemId", message: "العنصر مطلوب" });
    }

    if (!params.movementType || !["in", "out", "adjustment"].includes(params.movementType)) {
        errors.push({ field: "movementType", message: "نوع الحركة مطلوب" });
    }

    if (params.quantityDelta === undefined || params.quantityDelta === null || params.quantityDelta <= 0) {
        errors.push({ field: "quantityDelta", message: "الكمية يجب أن تكون أكبر من صفر" });
    }

    if (!params.operator || params.operator.trim() === "") {
        errors.push({ field: "operator", message: "المسؤول مطلوب" });
    }

    return errors;
}
