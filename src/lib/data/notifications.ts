import { type Unsubscribe } from "firebase/firestore";
import { subscribeToVaccineSchedules, type VaccineSchedule } from "./vaccines";
import { subscribeToLossRecords, type LossRecord, calculateDailyMortalityPercent } from "./losses";
import { subscribeToInventoryItems, type InventoryItem } from "./warehouse";

// ─── Types ──────────────────────────────────────────────────────────

export type NotificationSeverity = "critical" | "warning" | "info";
export type NotificationCategory = "vaccine" | "mortality" | "stock";

export interface FarmNotification {
    id: string; // Composite key
    category: NotificationCategory;
    severity: NotificationSeverity;
    title: string;
    message: string;
    farmId: string;
    fieldId?: string;
    sourceId: string; // ID of the source document (vaccine id, item id, etc)
    dateKey: string; // YYYY-MM-DD relevant to the alert
    createdAt: number; // For sorting
}

export interface NotificationsSummary {
    alerts: FarmNotification[];
    activeCount: number;
    criticalCount: number;
}

// ─── Builder Logic ──────────────────────────────────────────────────

interface BuildParams {
    userId: string;
    farmId: string;
    vaccines: VaccineSchedule[];
    losses: LossRecord[];
    inventory: InventoryItem[];
}

/**
 * Pure function to derive alerts from raw data
 */
export function buildFarmNotifications({
    farmId,
    vaccines,
    losses,
    inventory,
}: BuildParams): NotificationsSummary {
    const alerts: FarmNotification[] = [];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const nowTs = now.getTime();

    // 1. Vaccine Alerts
    vaccines.forEach(v => {
        if (v.status === 'completed') return;

        // Overdue
        if (v.scheduledDate < todayStr) {
            alerts.push({
                id: `vac_over_${v.id}`,
                category: "vaccine",
                severity: "critical",
                title: "لقاح متأخر",
                message: `اللقاح ${v.vaccineName} كان مستحقاً يوم ${v.scheduledDate}`,
                farmId,
                fieldId: v.fieldId,
                sourceId: v.id,
                dateKey: v.scheduledDate,
                createdAt: new Date(v.scheduledDate).getTime(), // Sort by due date
            });
        }
        // Due Today
        else if (v.scheduledDate === todayStr) {
            alerts.push({
                id: `vac_due_${v.id}`,
                category: "vaccine",
                severity: "warning",
                title: "لقاح اليوم",
                message: `اللقاح ${v.vaccineName} مستحق اليوم`,
                farmId,
                fieldId: v.fieldId,
                sourceId: v.id,
                dateKey: v.scheduledDate,
                createdAt: nowTs,
            });
        }
    });

    // 2. Mortality Alerts (Current day/Recent high mortality)
    // We scan loss records. To avoid old alerts, let's limit to the last 3 days?
    // Prompt says: "Daily mortality percent ... trigger alert if >= 1.5 or count >= 30".
    // It doesn't specify time window. I'll show alerts for "Today" and "Yesterday" if they were high.
    // Showing historical high mortality alerts might be noisy unless they were acknowledged (which we don't track here).
    // Let's restrict to *Today* for now to be "Real operational alerts".
    // Or maybe last 24h? The records have "date" YYYY-MM-DD.
    // Let's filter for records where date === todayStr.

    losses.forEach(l => {
        if (l.date !== todayStr) return; // Only today's mortality

        const percent = calculateDailyMortalityPercent(l.deathsCount, l.liveBirdsStartOfDay);
        const isHighPercent = percent >= 1.5;
        const isHighCount = l.deathsCount >= 30;

        if (isHighPercent || isHighCount) {
            alerts.push({
                id: `mort_high_${l.id}`,
                category: "mortality",
                severity: "critical",
                title: "نسبة نفوق مرتفعة",
                message: `تم تسجيل ${l.deathsCount} حالة نفوق (${percent.toFixed(1)}%) في ${l.fieldName}`,
                farmId,
                fieldId: l.fieldId,
                sourceId: l.id,
                dateKey: l.date,
                createdAt: l.createdAt,
            });
        }
    });

    // 3. Stock Alerts
    inventory.forEach(item => {
        // Empty
        if (item.quantity <= 0) {
            alerts.push({
                id: `stock_empty_${item.id}`,
                category: "stock",
                severity: "critical",
                title: "نفاذ مخزون",
                message: `المنتج ${item.name} نفد بالكامل!`,
                farmId,
                sourceId: item.id,
                dateKey: todayStr,
                createdAt: item.updatedAt,
            });
        }
        // Critical / Low (using items status logic or simple thresholds)
        else if (item.status === 'critical' || item.quantity <= (item.minThreshold * 0.5)) {
            alerts.push({
                id: `stock_crit_${item.id}`,
                category: "stock",
                severity: "warning",
                title: "مخزون حرج",
                message: `المنتج ${item.name} وصل لمستوى حرج (${item.quantity} ${item.unit})`,
                farmId,
                sourceId: item.id,
                dateKey: todayStr,
                createdAt: item.updatedAt,
            });
        }
    });

    // Sort: Critical first, then by date (newest first)
    alerts.sort((a, b) => {
        if (a.severity === 'critical' && b.severity !== 'critical') return -1;
        if (a.severity !== 'critical' && b.severity === 'critical') return 1;
        return b.createdAt - a.createdAt;
    });

    return {
        alerts,
        activeCount: alerts.length,
        criticalCount: alerts.filter(a => a.severity === 'critical').length
    };
}

// ─── Subscription ───────────────────────────────────────────────────

export function subscribeToFarmNotifications(
    userId: string,
    farmId: string,
    onData: (summary: NotificationsSummary) => void,
    onError?: (error: Error) => void
): Unsubscribe {
    let vaccines: VaccineSchedule[] = [];
    let losses: LossRecord[] = [];
    let inventory: InventoryItem[] = [];

    let loadedInfo = { v: false, l: false, i: false };

    const checkAndEmit = () => {
        // Optional: Wait for all to load initially? 
        // Or emit partials? Better to emit what have.
        // But to avoid flickering "0 alerts", maybe wait? 
        // Let's emit whenever any data changes, but maybe mark "loading" if we wanted.
        // For simplicity, just build with empty arrays if not loaded yet.
        const summary = buildFarmNotifications({
            userId,
            farmId,
            vaccines,
            losses,
            inventory,
        });
        onData(summary);
    };

    const unsubV = subscribeToVaccineSchedules(userId, farmId, (data) => {
        vaccines = data;
        loadedInfo.v = true;
        checkAndEmit();
    }, onError);

    const unsubL = subscribeToLossRecords(userId, farmId, (data) => {
        losses = data;
        loadedInfo.l = true;
        checkAndEmit();
    }, onError);

    const unsubI = subscribeToInventoryItems(userId, farmId, (data) => {
        inventory = data;
        loadedInfo.i = true;
        checkAndEmit();
    }, onError);

    return () => {
        unsubV();
        unsubL();
        unsubI();
    };
}
