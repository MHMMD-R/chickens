import { collection, query, onSnapshot, orderBy } from "firebase/firestore";
import { db } from "./firebase";

// Minimal interfaces for input data
interface VaccineData {
    id: string;
    status: string;
    scheduledDate: string;
    vaccineName: string;
}

interface LossData {
    id: string;
    date: string;
    deathsCount: number;
    liveBirdsStartOfDay: number;
    fieldName?: string;
    createdAt?: number;
    fieldId?: string;
}

interface InventoryData {
    id: string;
    quantity: number;
    name: string;
    status: string; // 'critical', 'low', etc
    minThreshold: number;
    unit: string;
    updatedAt?: number;
}

// Reuse types or define them locally since we can't import
type NotificationSeverity = "critical" | "warning" | "info";
type NotificationCategory = "vaccine" | "mortality" | "stock";

export interface OperationalAlert {
    id: string;
    category: NotificationCategory;
    severity: NotificationSeverity;
    title: string;
    message: string;
    farmId: string;
    farmName?: string; // Dashboard specific
    dateKey: string;
    createdAt: number;
}

// Helper to compute alerts (duplicated logic to avoid dependency issues)
function computeFarmAlerts(
    farmId: string,
    farmName: string,
    vaccines: VaccineData[],
    losses: LossData[],
    inventory: InventoryData[]
): OperationalAlert[] {
    const alerts: OperationalAlert[] = [];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const nowTs = now.getTime();

    // Vaccines
    vaccines.forEach(v => {
        if (v.status === 'completed') return;
        if (v.scheduledDate < todayStr) {
            alerts.push({
                id: `vac_over_${v.id}`,
                category: "vaccine",
                severity: "critical",
                title: "لقاح متأخر",
                message: `اللقاح ${v.vaccineName} متأخر في ${farmName}`,
                farmId, farmName,
                dateKey: v.scheduledDate,
                createdAt: new Date(v.scheduledDate).getTime()
            });
        } else if (v.scheduledDate === todayStr) {
            alerts.push({
                id: `vac_due_${v.id}`,
                category: "vaccine",
                severity: "warning",
                title: "لقاح اليوم",
                message: `اللقاح ${v.vaccineName} مستحق اليوم في ${farmName}`,
                farmId, farmName,
                dateKey: v.scheduledDate,
                createdAt: nowTs
            });
        }
    });

    // Losses (Today only for alerts)
    losses.forEach(l => {
        if (l.date !== todayStr) return;
        const percent = l.liveBirdsStartOfDay > 0 ? (l.deathsCount / l.liveBirdsStartOfDay) * 100 : 0;
        if (percent >= 1.5 || l.deathsCount >= 30) {
            alerts.push({
                id: `mort_high_${l.id}`,
                category: "mortality",
                severity: "critical",
                title: "نفوق مرتفع",
                message: `تم تسجيل ${l.deathsCount} حالة (${percent.toFixed(1)}%) في ${farmName} / ${l.fieldName || '?'}`,
                farmId, farmName,
                dateKey: l.date,
                createdAt: l.createdAt || nowTs
            });
        }
    });

    // Inventory
    inventory.forEach(i => {
        if (i.quantity <= 0) {
            alerts.push({
                id: `stock_empty_${i.id}`,
                category: "stock",
                severity: "critical",
                title: "نفاذ مخزون",
                message: `المنتج ${i.name} نفد في ${farmName}`,
                farmId, farmName,
                dateKey: todayStr,
                createdAt: i.updatedAt || nowTs
            });
        } else if (i.status === 'critical' || i.quantity <= (i.minThreshold * 0.5)) {
            alerts.push({
                id: `stock_crit_${i.id}`,
                category: "stock",
                severity: "warning",
                title: "مخزون حرج",
                message: `المنتج ${i.name} حرج (${i.quantity} ${i.unit}) في ${farmName}`,
                farmId, farmName,
                dateKey: todayStr,
                createdAt: i.updatedAt || nowTs
            });
        }
    });

    return alerts;
}

export function subscribeToOperationalAlerts(
    farmIds: string[],
    onData: (alerts: OperationalAlert[]) => void,
    onError?: (error: any) => void
) {
    if (!farmIds || farmIds.length === 0) {
        onData([]);
        return () => { };
    }

    const unsubscribers: (() => void)[] = [];
    const farmData: Record<string, { v: VaccineData[], l: LossData[], i: InventoryData[] }> = {};

    const update = () => {
        let allAlerts: OperationalAlert[] = [];
        farmIds.forEach(farmId => {
            const d = farmData[farmId];
            if (d) {
                // We use farmId as farmName since we don't have a broad names mapping anymore
                allAlerts = [...allAlerts, ...computeFarmAlerts(farmId, farmId, d.v, d.l, d.i)];
            }
        });
        // Sort
        allAlerts.sort((a, b) => {
            if (a.severity === 'critical' && b.severity !== 'critical') return -1;
            if (a.severity !== 'critical' && b.severity === 'critical') return 1;
            return b.createdAt - a.createdAt;
        });
        onData(allAlerts);
    };

    farmIds.forEach(farmId => {
        farmData[farmId] = { v: [], l: [], i: [] };

        // Subscribe Vaccines
        const vQ = query(collection(db, `farms/${farmId}/vaccinationSchedules`));
        unsubscribers.push(onSnapshot(vQ, snap => {
            farmData[farmId].v = snap.docs.map(d => ({ id: d.id, ...d.data() })) as unknown as VaccineData[];
            update();
        }, error => {
            console.error(`Error fetching vaccines for farm ${farmId}:`, error);
            if (onError) onError(error);
        }));

        // Subscribe Losses
        const lQ = query(collection(db, `farms/${farmId}/lossRecords`), orderBy('date', 'desc'));
        unsubscribers.push(onSnapshot(lQ, snap => {
            farmData[farmId].l = snap.docs.map(d => ({ id: d.id, ...d.data() })) as unknown as LossData[];
            update();
        }, error => {
            console.error(`Error fetching losses for farm ${farmId}:`, error);
            if (onError) onError(error);
        }));

        // Subscribe Inventory
        const iQ = query(collection(db, `farms/${farmId}/inventoryItems`));
        unsubscribers.push(onSnapshot(iQ, snap => {
            farmData[farmId].i = snap.docs.map(d => ({ id: d.id, ...d.data() })) as unknown as InventoryData[];
            update();
        }, error => {
            console.error(`Error fetching inventory for farm ${farmId}:`, error);
            if (onError) onError(error);
        }));
    });

    return () => {
        unsubscribers.forEach(u => u());
    };
}
