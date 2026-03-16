/**
 * Dashboard Data Layer
 * Aggregates real-time data for Quick Stats and dashboard KPIs
 *
 * KPI Formulas:
 *   إجمالي الطيور       = sum(fields.birds)
 *   الحظائر النشطة      = count of fields where birds > 0
 *   استهلاك العلف اليوم  = sum(todayKg) for feed records matching local today
 *   التنبيهات النشطة    = overdue vaccines + critical mortality days (last 7d) + critical stock items
 *
 * Sparklines are built from *real* grouped daily data only.
 * If no historical data exists for a given KPI, sparkline is null (hidden).
 */

import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../config/firebase";
import { subscribeToFields, type Field } from "./fields";
import { subscribeToFeedRecords, type FeedRecord } from "./feeding";
import { subscribeToVaccineSchedules, type VaccineSchedule } from "./vaccines";
import { subscribeToLossRecords, type LossRecord } from "./losses";
import type { InventoryItem } from "./warehouse";

const FIRESTORE_SYNC_ENABLED = import.meta.env.VITE_ENABLE_FIRESTORE_SYNC === "true";

// ─── Types ──────────────────────────────────────────────────────────

export interface DashboardQuickStats {
    totalBirds: number;
    activeFields: number;
    todayFeedConsumption: number;
    activeAlerts: number;
    // Sparkline data (last 7 local days) – null means "no data, hide sparkline"
    birdsSparkline: number[] | null;
    feedSparkline: number[] | null;
    alertsSparkline: number[] | null;
}

// ─── Local-Date Helpers ─────────────────────────────────────────────

/** YYYY-MM-DD in the browser's local timezone */
export function toLocalDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/** Start of the local day (00:00:00.000) */
export function startOfLocalDay(date: Date = new Date()): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

/** Last N local-day keys, oldest first (e.g. N=7 → [6 days ago … today]) */
export function lastNDaysLocal(n: number): string[] {
    const keys: string[] = [];
    for (let i = n - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        keys.push(toLocalDateKey(d));
    }
    return keys;
}

// ─── Aggregation Functions ──────────────────────────────────────────

function computeTotalBirds(fields: Field[]): number {
    return fields.reduce((sum, f) => sum + (f.birds || 0), 0);
}

function computeActiveFields(fields: Field[]): number {
    // A field is "active" when it has at least one bird
    return fields.filter((f) => (f.birds || 0) > 0).length;
}

function computeTodayFeedConsumption(feedRecords: FeedRecord[]): number {
    const today = toLocalDateKey(new Date());
    return feedRecords
        .filter((r) => r.date === today)
        .reduce((sum, r) => sum + (r.todayKg || 0), 0);
}

function computeActiveAlerts(
    vaccines: VaccineSchedule[],
    losses: LossRecord[],
    inventory: InventoryItem[],
): number {
    let alerts = 0;
    const today = toLocalDateKey(new Date());

    // 1) Overdue vaccines: status === "overdue" OR (scheduledDate < today AND status === "scheduled")
    alerts += vaccines.filter(
        (v) => v.status === "overdue" || (v.scheduledDate < today && v.status === "scheduled"),
    ).length;

    // 2) Critical stock items
    alerts += inventory.filter((i) => i.status === "critical").length;

    // 3) High-mortality days in last 7 local days (daily mortality > 1.5%)
    const last7 = new Set(lastNDaysLocal(7));
    const recentLosses = losses.filter((l) => last7.has(l.date));
    const highMortalityDays = new Set<string>();
    recentLosses.forEach((l) => {
        const pct = l.liveBirdsStartOfDay > 0 ? (l.deathsCount / l.liveBirdsStartOfDay) * 100 : 0;
        if (pct > 1.5) highMortalityDays.add(l.date);
    });
    alerts += highMortalityDays.size;

    return alerts;
}

// ─── Sparkline Builders (real data only) ────────────────────────────

/**
 * Birds sparkline: we don't have historical per-day bird counts,
 * so always return null to hide the sparkline.
 */
function buildBirdsSparkline(): number[] | null {
    return null;
}

/** Feed sparkline: sum(todayKg) grouped by each of last 7 local days */
function buildFeedSparkline(feedRecords: FeedRecord[]): number[] | null {
    const days = lastNDaysLocal(7);
    const totals: number[] = days.map((dayKey) =>
        feedRecords
            .filter((r) => r.date === dayKey)
            .reduce((sum, r) => sum + (r.todayKg || 0), 0),
    );
    return totals.some((v) => v > 0) ? totals : null;
}

/** Alerts sparkline: real overdue-vaccine + high-mortality counts per day */
function buildAlertsSparkline(
    vaccines: VaccineSchedule[],
    losses: LossRecord[],
): number[] | null {
    const days = lastNDaysLocal(7);
    const dailyAlerts: number[] = [];

    for (const dayKey of days) {
        let dayAlerts = 0;

        // Overdue vaccines on that day (scheduled <= dayKey and still scheduled/overdue)
        dayAlerts += vaccines.filter(
            (v) => v.scheduledDate <= dayKey && (v.status === "overdue" || v.status === "scheduled"),
        ).length;

        // High mortality for that specific day
        const dayLosses = losses.filter((l) => l.date === dayKey);
        const hasHighMortality = dayLosses.some((l) => {
            const pct = l.liveBirdsStartOfDay > 0 ? (l.deathsCount / l.liveBirdsStartOfDay) * 100 : 0;
            return pct > 1.5;
        });
        if (hasHighMortality) dayAlerts += 1;

        dailyAlerts.push(dayAlerts);
    }

    // NOTE: inventory alerts are excluded from sparkline history because
    // we only have current-snapshot status, not per-day history.
    return dailyAlerts.some((v) => v > 0) ? dailyAlerts : null;
}

// ─── Real-time Subscription ─────────────────────────────────────────

function subscribeToQuickStatsLocal(
    _userId: string,
    farmId: string,
    onData: (stats: DashboardQuickStats) => void,
    onError?: (error: Error) => void,
): () => void {
    let fields: Field[] = [];
    let feedRecords: FeedRecord[] = [];
    let vaccines: VaccineSchedule[] = [];
    let losses: LossRecord[] = [];
    const inventory: InventoryItem[] = [];

    let fieldsLoaded = false;
    let feedLoaded = false;
    let vaccinesLoaded = false;
    let lossesLoaded = false;

    const recompute = () => {
        if (fieldsLoaded && feedLoaded && vaccinesLoaded && lossesLoaded) {
            const stats: DashboardQuickStats = {
                totalBirds: computeTotalBirds(fields),
                activeFields: computeActiveFields(fields),
                todayFeedConsumption: computeTodayFeedConsumption(feedRecords),
                activeAlerts: computeActiveAlerts(vaccines, losses, inventory),
                birdsSparkline: buildBirdsSparkline(),
                feedSparkline: buildFeedSparkline(feedRecords),
                alertsSparkline: buildAlertsSparkline(vaccines, losses),
            };
            onData(stats);
        }
    };

    return subscribeToDashboardDependencies(_userId, farmId, {
        onFields: (d) => { fields = d; fieldsLoaded = true; recompute(); },
        onFeed: (d) => { feedRecords = d; feedLoaded = true; recompute(); },
        onVaccines: (d) => { vaccines = d; vaccinesLoaded = true; recompute(); },
        onLosses: (d) => { losses = d; lossesLoaded = true; recompute(); },
        onError
    });
}

function subscribeToDashboardDependencies(
    userId: string, farmId: string,
    callbacks: { onFields: (d: any) => void, onFeed: (d: any) => void, onVaccines: (d: any) => void, onLosses: (d: any) => void, onError?: (err: any) => void }
) {
    // Avoid circular import issues, import on demand or use already imported types. 
    // Wait, the imports at the top are just types. I need the actual subscribe functions.
    // I should add the imports at the top. Let's do that in another block.
    // For now, assume they will be imported.
    const boundaryDate = lastNDaysLocal(10)[0];

    const unsubFields = subscribeToFields(userId, farmId, callbacks.onFields, callbacks.onError);
    const unsubFeed = subscribeToFeedRecords(userId, farmId, (data) => callbacks.onFeed(data.filter(r => r.date >= boundaryDate)), callbacks.onError);
    const unsubVaccines = subscribeToVaccineSchedules(userId, farmId, callbacks.onVaccines, callbacks.onError);
    const unsubLosses = subscribeToLossRecords(userId, farmId, (data) => callbacks.onLosses(data.filter(r => r.date >= boundaryDate)), callbacks.onError);

    return () => {
        unsubFields();
        unsubFeed();
        unsubVaccines();
        unsubLosses();
    };
}

export function subscribeToQuickStats(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (stats: DashboardQuickStats) => void,
    onError?: (error: Error) => void,
): () => void {
    if (!FIRESTORE_SYNC_ENABLED) {
        return subscribeToQuickStatsLocal(_userId, farmId, onData, onError);
    }

    // State holders
    let fields: Field[] = [];
    let feedRecords: FeedRecord[] = [];
    let vaccines: VaccineSchedule[] = [];
    let losses: LossRecord[] = [];
    let inventory: InventoryItem[] = [];

    let fieldsLoaded = false;
    let feedLoaded = false;
    let vaccinesLoaded = false;
    let lossesLoaded = false;
    let inventoryLoaded = false;

    const recompute = () => {
        if (fieldsLoaded && feedLoaded && vaccinesLoaded && lossesLoaded && inventoryLoaded) {
            const stats: DashboardQuickStats = {
                totalBirds: computeTotalBirds(fields),
                activeFields: computeActiveFields(fields),
                todayFeedConsumption: computeTodayFeedConsumption(feedRecords),
                activeAlerts: computeActiveAlerts(vaccines, losses, inventory),
                birdsSparkline: buildBirdsSparkline(),
                feedSparkline: buildFeedSparkline(feedRecords),
                alertsSparkline: buildAlertsSparkline(vaccines, losses),
            };
            onData(stats);
        }
    };

    // Bounded date filter for feed + losses (only last ~10 days for sparklines + today)
    const boundaryDate = lastNDaysLocal(10)[0]; // 10 days ago, oldest key

    // 1) Fields (small collection, no date filter needed)
    const fieldsUnsub = onSnapshot(
        query(collection(db, "farms", farmId, "fields")),
        (snap) => {
            fields = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Field));
            fieldsLoaded = true;
            recompute();
        },
        (err) => onError?.(err),
    );

    // 2) Feed records (bounded to recent days)
    const feedUnsub = onSnapshot(
        query(
            collection(db, "farms", farmId, "feedRecords"),
            where("date", ">=", boundaryDate),
        ),
        (snap) => {
            feedRecords = snap.docs.map((d) => ({ id: d.id, ...d.data() } as FeedRecord));
            feedLoaded = true;
            recompute();
        },
        (err) => onError?.(err),
    );

    // 3) Vaccine schedules (small collection, no date filter needed)
    const vaccinesUnsub = onSnapshot(
        query(collection(db, "farms", farmId, "vaccinationSchedules")),
        (snap) => {
            vaccines = snap.docs.map((d) => ({ id: d.id, ...d.data() } as VaccineSchedule));
            vaccinesLoaded = true;
            recompute();
        },
        (err) => onError?.(err),
    );

    // 4) Loss records (bounded to recent days)
    const lossesUnsub = onSnapshot(
        query(
            collection(db, "farms", farmId, "lossRecords"),
            where("date", ">=", boundaryDate),
        ),
        (snap) => {
            losses = snap.docs.map((d) => ({ id: d.id, ...d.data() } as LossRecord));
            lossesLoaded = true;
            recompute();
        },
        (err) => onError?.(err),
    );

    // 5) Inventory items (small collection, no date filter needed)
    const inventoryUnsub = onSnapshot(
        query(collection(db, "farms", farmId, "inventoryItems")),
        (snap) => {
            inventory = snap.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryItem));
            inventoryLoaded = true;
            recompute();
        },
        (err) => onError?.(err),
    );

    // Cleanup all subscriptions
    return () => {
        fieldsUnsub();
        feedUnsub();
        vaccinesUnsub();
        lossesUnsub();
        inventoryUnsub();
    };
}

// ─── Formatting Helpers ─────────────────────────────────────────────

export function formatNumber(num: number): string {
    return num.toLocaleString("ar-IQ");
}

export function formatFeedStatus(kg: number): string {
    if (kg === 0) return "\u0644\u0627 \u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A";
    if (kg < 100) return "\u0645\u0646\u062E\u0641\u0636";
    if (kg < 500) return "\u0645\u062A\u0648\u0633\u0637";
    return "\u062C\u064A\u062F";
}
