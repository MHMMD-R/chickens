import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ArrowRight,
    Package,
    Plus,
    X,
    Loader2,
    Pencil,
    Trash2,
    AlertTriangle,
    AlertCircle,
    CheckCircle2,
    ArrowUpCircle,
    ArrowDownCircle,
    RotateCcw,
    Filter,
    Download,
    Wheat,
    Pill,
    History,
    Bell,
    Search,
} from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import {
    subscribeToInventoryItems,
    subscribeToStockMovements,
    createInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    applyStockMovement,
    computeInventoryAlerts,
    getInventorySummary,
    getTodaysMovementsCount,
    exportInventoryToCSV,
    exportMovementsToCSV,
    validateInventoryItem,
    validateStockMovement,
    type InventoryItem,
    type StockMovement,
    type InventoryItemType,
    type MovementType,
    type InventoryStatus,
    type ValidationError,
} from '../../lib/data/warehouse';

const accent = "#F28B1A";

// ─── Mock Cycles for Movement Destination ────────────────────────────

interface Cycle {
    id: string;
    name: string;
}

const MOCK_CYCLES: Cycle[] = [
    { id: "cycle_001", name: "الدورة 1 - حقل A" },
    { id: "cycle_002", name: "الدورة 2 - حقل B" },
    { id: "cycle_003", name: "الدورة 3 - حقل C" },
];

// ─── Form States ─────────────────────────────────────────────────────

interface ItemFormState {
    type: InventoryItemType | "";
    name: string;
    unit: string;
    quantity: string;
    minThreshold: string;
    location: string;
    notes: string;
}

interface MovementFormState {
    itemId: string;
    movementType: MovementType | "";
    quantityDelta: string;
    toDestination: string;
    fieldId: string;
    cycleId: string;
    operator: string;
    notes: string;
}

const INITIAL_ITEM_FORM: ItemFormState = {
    type: "",
    name: "",
    unit: "",
    quantity: "",
    minThreshold: "",
    location: "",
    notes: "",
};

const INITIAL_MOVEMENT_FORM: MovementFormState = {
    itemId: "",
    movementType: "",
    quantityDelta: "",
    toDestination: "",
    fieldId: "",
    cycleId: "",
    operator: "",
    notes: "",
};

// ─── Components ──────────────────────────────────────────────────────

export function WarehousePage({ onBack }: { onBack: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Data states
    const [items, setItems] = useState<InventoryItem[]>([]);
    const [movements, setMovements] = useState<StockMovement[]>([]);
    const [fields, setFields] = useState<Field[]>([]);

    // Loading states
    const [loading, setLoading] = useState(true);

    // Active tab
    const [activeTab, setActiveTab] = useState<'overview' | 'feed' | 'medicine' | 'movements' | 'alerts'>('overview');

    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [filterType, setFilterType] = useState<InventoryItemType | "">("");
    const [filterStatus, setFilterStatus] = useState<InventoryStatus | "">("");
    const [movementFilterType, setMovementFilterType] = useState<MovementType | "">("");
    const [movementFilterItemType, setMovementFilterItemType] = useState<InventoryItemType | "">("");
    const [movementDateFrom, setMovementDateFrom] = useState("");
    const [movementDateTo, setMovementDateTo] = useState("");

    // Modal states
    const [showItemForm, setShowItemForm] = useState(false);
    const [showMovementForm, setShowMovementForm] = useState(false);
    const [editItemId, setEditItemId] = useState<string | null>(null);
    const [selectedItemForMovement, setSelectedItemForMovement] = useState<InventoryItem | null>(null);

    // Form states
    const [itemForm, setItemForm] = useState<ItemFormState>(INITIAL_ITEM_FORM);
    const [movementForm, setMovementForm] = useState<MovementFormState>(INITIAL_MOVEMENT_FORM);
    const [formErrors, setFormErrors] = useState<ValidationError[]>([]);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);

    // Subscribe to data
    useEffect(() => {
        setLoading(true);

        const unsubItems = subscribeToInventoryItems(userId, farmId, (data) => {
            setItems(data);
        });

        const unsubMovements = subscribeToStockMovements(userId, farmId, (data) => {
            setMovements(data);
            setLoading(false);
        });

        const unsubFields = subscribeToFields(userId, farmId, (data) => {
            setFields(data);
        });

        return () => {
            unsubItems();
            unsubMovements();
            unsubFields();
        };
    }, [userId, farmId]);

    // Computed data
    const summary = useMemo(() => getInventorySummary(items), [items]);
    const alerts = useMemo(() => computeInventoryAlerts(items), [items]);
    const todaysMovements = useMemo(() => getTodaysMovementsCount(movements), [movements]);

    const filteredItems = useMemo(() => {
        return items.filter((item) => {
            if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            if (filterType && item.type !== filterType) return false;
            if (filterStatus && item.status !== filterStatus) return false;
            return true;
        });
    }, [items, searchQuery, filterType, filterStatus]);

    const filteredMovements = useMemo(() => {
        return movements.filter((m) => {
            if (movementFilterType && m.movementType !== movementFilterType) return false;
            if (movementFilterItemType && m.itemType !== movementFilterItemType) return false;
            if (movementDateFrom) {
                const mDate = new Date(m.createdAt).toISOString().slice(0, 10);
                if (mDate < movementDateFrom) return false;
            }
            if (movementDateTo) {
                const mDate = new Date(m.createdAt).toISOString().slice(0, 10);
                if (mDate > movementDateTo) return false;
            }
            return true;
        });
    }, [movements, movementFilterType, movementFilterItemType, movementDateFrom, movementDateTo]);

    const feedItems = useMemo(() => filteredItems.filter((i) => i.type === "feed"), [filteredItems]);
    const medicineItems = useMemo(() => filteredItems.filter((i) => i.type === "medicine"), [filteredItems]);

    // Form handlers
    const handleOpenItemForm = useCallback((item?: InventoryItem) => {
        if (item) {
            setEditItemId(item.id);
            setItemForm({
                type: item.type,
                name: item.name,
                unit: item.unit,
                quantity: item.quantity.toString(),
                minThreshold: item.minThreshold.toString(),
                location: item.location,
                notes: item.notes || "",
            });
        } else {
            setEditItemId(null);
            setItemForm(INITIAL_ITEM_FORM);
        }
        setFormErrors([]);
        setShowItemForm(true);
    }, []);

    const handleCloseItemForm = useCallback(() => {
        setShowItemForm(false);
        setEditItemId(null);
        setItemForm(INITIAL_ITEM_FORM);
        setFormErrors([]);
    }, []);

    const handleOpenMovementForm = useCallback((item: InventoryItem, type?: MovementType) => {
        setSelectedItemForMovement(item);
        setMovementForm({
            ...INITIAL_MOVEMENT_FORM,
            itemId: item.id,
            movementType: type || "",
            operator: "",
        });
        setFormErrors([]);
        setShowMovementForm(true);
    }, []);

    const handleCloseMovementForm = useCallback(() => {
        setShowMovementForm(false);
        setSelectedItemForMovement(null);
        setMovementForm(INITIAL_MOVEMENT_FORM);
        setFormErrors([]);
    }, []);

    const handleSubmitItem = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        setFormErrors([]);

        const data = {
            type: itemForm.type as InventoryItemType,
            name: itemForm.name,
            unit: itemForm.unit,
            quantity: parseFloat(itemForm.quantity) || 0,
            minThreshold: parseFloat(itemForm.minThreshold) || 0,
            location: itemForm.location,
            notes: itemForm.notes,
        };

        const errors = validateInventoryItem(data);
        if (errors.length > 0) {
            setFormErrors(errors);
            return;
        }

        setSaving(true);
        try {
            if (editItemId) {
                await updateInventoryItem(userId, farmId, editItemId, data);
            } else {
                await createInventoryItem(userId, farmId, data);
            }
            handleCloseItemForm();
        } catch (error: any) {
            console.error("Error saving item:", error);
            setFormErrors([{ field: "general", message: error.message || "حدث خطأ أثناء الحفظ" }]);
        } finally {
            setSaving(false);
        }
    }, [itemForm, editItemId, userId, farmId, handleCloseItemForm]);

    const handleSubmitMovement = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        setFormErrors([]);

        const params = {
            itemId: movementForm.itemId,
            movementType: movementForm.movementType as MovementType,
            quantityDelta: parseFloat(movementForm.quantityDelta) || 0,
            toDestination: movementForm.toDestination || undefined,
            fieldId: movementForm.fieldId || undefined,
            fieldName: movementForm.fieldId ? fields.find((f) => f.id === movementForm.fieldId)?.name : undefined,
            cycleId: movementForm.cycleId || undefined,
            cycleName: movementForm.cycleId ? MOCK_CYCLES.find((c) => c.id === movementForm.cycleId)?.name : undefined,
            operator: movementForm.operator,
            notes: movementForm.notes || undefined,
        };

        const errors = validateStockMovement(params);
        if (errors.length > 0) {
            setFormErrors(errors);
            return;
        }

        setSaving(true);
        try {
            await applyStockMovement(userId, farmId, params);
            handleCloseMovementForm();
        } catch (error: any) {
            console.error("Error applying movement:", error);
            setFormErrors([{ field: "general", message: error.message || "حدث خطأ أثناء تنفيذ الحركة" }]);
        } finally {
            setSaving(false);
        }
    }, [movementForm, fields, userId, farmId, handleCloseMovementForm]);

    const handleDeleteItem = useCallback(async (id: string, force: boolean = false) => {
        const item = items.find((i) => i.id === id);
        if (!item) return;

        const confirmMsg = item.quantity > 0 && !force
            ? "هذا العنصر له مخزون متبقي. هل تريد حذفه مع المخزون؟"
            : "هل أنت متأكد من حذف هذا العنصر؟";

        if (!confirm(confirmMsg)) return;

        setDeleting(id);
        try {
            await deleteInventoryItem(userId, farmId, id, force || item.quantity === 0);
        } catch (error: any) {
            console.error("Error deleting item:", error);
            alert(error.message || "حدث خطأ أثناء الحذف");
        } finally {
            setDeleting(null);
        }
    }, [items, userId, farmId]);

    const clearFilters = useCallback(() => {
        setSearchQuery("");
        setFilterType("");
        setFilterStatus("");
    }, []);

    const clearMovementFilters = useCallback(() => {
        setMovementFilterType("");
        setMovementFilterItemType("");
        setMovementDateFrom("");
        setMovementDateTo("");
    }, []);

    // Status badge component
    const StatusBadge = ({ status }: { status: InventoryStatus }) => {
        const styles = {
            normal: "bg-green-500/10 text-green-500",
            low: "bg-text-muted/10 text-text-secondary",
            critical: "bg-red-500/10 text-red-500",
        };
        const labels = {
            normal: "طبيعي",
            low: "منخفض",
            critical: "حرج",
        };
        return (
            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs ${styles[status]}`}>
                {status === "critical" && <AlertCircle size={12} />}
                {status === "low" && <AlertTriangle size={12} />}
                {status === "normal" && <CheckCircle2 size={12} />}
                {labels[status]}
            </span>
        );
    };

    // Movement type badge
    const MovementTypeBadge = ({ type }: { type: MovementType }) => {
        const styles = {
            in: "bg-green-500/10 text-green-500",
            out: "bg-red-500/10 text-red-500",
            adjustment: "bg-text-muted/10 text-text-secondary",
        };
        const labels = {
            in: "وارد",
            out: "صادر",
            adjustment: "تسوية",
        };
        const icons = {
            in: ArrowUpCircle,
            out: ArrowDownCircle,
            adjustment: RotateCcw,
        };
        const Icon = icons[type];
        return (
            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs ${styles[type]}`}>
                <Icon size={12} />
                {labels[type]}
            </span>
        );
    };

    // ─── Render ─────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen bg-bg-primary" dir="rtl">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-bg-primary/95 backdrop-blur-md border-b border-border">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-4">
                            <button
                                onClick={onBack}
                                className="p-2 rounded-xl hover:bg-white/5 transition-colors"
                                style={{ color: accent }}
                            >
                                <ArrowRight size={22} />
                            </button>
                            <div className="flex items-center gap-3">
                                <div
                                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                                    style={{ background: `${accent}15`, color: accent }}
                                >
                                    <Package size={20} />
                                </div>
                                <div>
                                    <h1 className="text-lg font-bold text-text-primary">إدارة المخزون</h1>
                                    <p className="text-xs text-text-muted">متابعة المخزون والتحركات</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => handleOpenItemForm()}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90"
                                style={{ background: accent }}
                            >
                                <Plus size={16} />
                                إضافة عنصر
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                {/* KPI Cards */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">إجمالي العلف المتوفر</span>
                            <Wheat size={16} className="text-text-muted" />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {summary.totalFeed.toLocaleString("ar-IQ")}
                        </div>
                        <div className="text-xs text-text-muted mt-1">{summary.feedItems} عناصر</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">إجمالي الأدوية المتوفرة</span>
                            <Pill size={16} className="text-text-muted" />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {summary.totalMedicine.toLocaleString("ar-IQ")}
                        </div>
                        <div className="text-xs text-text-muted mt-1">{summary.medicineItems} عناصر</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">العناصر الحرجة</span>
                            <AlertCircle size={16} className={summary.criticalItems > 0 ? "text-red-500" : "text-text-muted"} />
                        </div>
                        <div className={`text-2xl font-bold tabular-nums ${summary.criticalItems > 0 ? 'text-red-500' : 'text-text-primary'}`}>
                            {summary.criticalItems}
                        </div>
                        <div className="text-xs text-text-muted mt-1">بحاجة لتوريد عاجل</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">تحركات اليوم</span>
                            <History size={16} className="text-text-muted" />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {todaysMovements}
                        </div>
                        <div className="text-xs text-text-muted mt-1">عملية</div>
                    </div>
                </section>

                {/* Tabs */}
                <div className="flex items-center gap-2 mb-6 border-b border-border overflow-x-auto">
                    {[
                        { id: 'overview', label: 'نظرة عامة', icon: Package },
                        { id: 'feed', label: 'مخزون العلف', icon: Wheat },
                        { id: 'medicine', label: 'مخزون الأدوية', icon: Pill },
                        { id: 'movements', label: 'سجل التحركات', icon: History },
                        { id: 'alerts', label: 'التنبيهات', icon: Bell, badge: alerts.length },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as typeof activeTab)}
                            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${activeTab === tab.id
                                ? 'text-accent border-accent'
                                : 'text-text-muted border-transparent hover:text-text-primary'
                                }`}
                        >
                            <tab.icon size={16} />
                            {tab.label}
                            {'badge' in tab && typeof tab.badge === 'number' && tab.badge > 0 && (
                                <span className="mr-1 px-1.5 py-0.5 rounded-md bg-red-500 text-white text-xs">
                                    {tab.badge}
                                </span>
                            )}
                        </button>
                    ))}
                </div>

                {/* Loading State */}
                {loading && (
                    <div className="flex items-center justify-center py-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: accent }} />
                    </div>
                )}

                {!loading && (
                    <>
                        {/* Overview Tab */}
                        {activeTab === 'overview' && (
                            <div className="space-y-6">
                                {/* Search and Filters */}
                                <section className="p-4 rounded-2xl bg-surface border border-border">
                                    <div className="flex flex-wrap items-center gap-4">
                                        <div className="flex-1 min-w-[200px]">
                                            <div className="relative">
                                                <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted" />
                                                <input
                                                    type="text"
                                                    value={searchQuery}
                                                    onChange={(e) => setSearchQuery(e.target.value)}
                                                    placeholder="بحث في المخزون..."
                                                    className="w-full pr-10 pl-4 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                                />
                                            </div>
                                        </div>
                                        <select
                                            value={filterStatus}
                                            onChange={(e) => setFilterStatus(e.target.value as InventoryStatus | "")}
                                            className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        >
                                            <option value="">جميع الحالات</option>
                                            <option value="normal">طبيعي</option>
                                            <option value="low">منخفض</option>
                                            <option value="critical">حرج</option>
                                        </select>
                                        {(searchQuery || filterStatus) && (
                                            <button
                                                onClick={clearFilters}
                                                className="flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
                                            >
                                                <RotateCcw size={12} />
                                                إعادة ضبط
                                            </button>
                                        )}
                                    </div>
                                </section>

                                {/* Inventory Table */}
                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {filteredItems.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">
                                            <Package size={48} className="mx-auto mb-4 opacity-30" />
                                            <p>لا توجد عناصر في المخزون</p>
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">العنصر</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النوع</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الكمية</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحد الأدنى</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحالة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الموقع</th>
                                                        <th className="px-4 py-3 text-center text-xs font-medium text-text-muted">إجراءات</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {filteredItems.map((item) => (
                                                        <tr key={item.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{item.name}</td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">
                                                                {item.type === "feed" ? "علف" : "دواء"}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">
                                                                {item.quantity.toLocaleString("ar-IQ")} {item.unit}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted tabular-nums">
                                                                {item.minThreshold.toLocaleString("ar-IQ")}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <StatusBadge status={item.status} />
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">{item.location}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "in")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-green-500 transition-colors"
                                                                        title="إضافة مخزون"
                                                                    >
                                                                        <ArrowUpCircle size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "out")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-red-500 transition-colors"
                                                                        title="صرف مخزون"
                                                                    >
                                                                        <ArrowDownCircle size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleOpenItemForm(item)}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-accent transition-colors"
                                                                        title="تعديل"
                                                                    >
                                                                        <Pencil size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDeleteItem(item.id)}
                                                                        disabled={deleting === item.id}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-red-500 transition-colors disabled:opacity-50"
                                                                        title="حذف"
                                                                    >
                                                                        {deleting === item.id ? (
                                                                            <Loader2 size={16} className="animate-spin" />
                                                                        ) : (
                                                                            <Trash2 size={16} />
                                                                        )}
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Feed Tab */}
                        {activeTab === 'feed' && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-lg font-medium text-text-primary">مخزون العلف</h2>
                                    <button
                                        onClick={() => exportInventoryToCSV(feedItems)}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                        style={{ color: accent, border: `1px solid ${accent}30` }}
                                    >
                                        <Download size={16} />
                                        تصدير CSV
                                    </button>
                                </div>
                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {feedItems.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">
                                            <Wheat size={48} className="mx-auto mb-4 opacity-30" />
                                            <p>لا يوجد علف في المخزون</p>
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الاسم</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الكمية</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحد الأدنى</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحالة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الموقع</th>
                                                        <th className="px-4 py-3 text-center text-xs font-medium text-text-muted">إجراءات</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {feedItems.map((item) => (
                                                        <tr key={item.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{item.name}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">
                                                                {item.quantity.toLocaleString("ar-IQ")} {item.unit}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted tabular-nums">
                                                                {item.minThreshold.toLocaleString("ar-IQ")}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <StatusBadge status={item.status} />
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">{item.location}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "in")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-green-500 transition-colors"
                                                                    >
                                                                        <ArrowUpCircle size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "out")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-red-500 transition-colors"
                                                                    >
                                                                        <ArrowDownCircle size={16} />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Medicine Tab */}
                        {activeTab === 'medicine' && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-lg font-medium text-text-primary">مخزون الأدوية</h2>
                                    <button
                                        onClick={() => exportInventoryToCSV(medicineItems)}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                        style={{ color: accent, border: `1px solid ${accent}30` }}
                                    >
                                        <Download size={16} />
                                        تصدير CSV
                                    </button>
                                </div>
                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {medicineItems.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">
                                            <Pill size={48} className="mx-auto mb-4 opacity-30" />
                                            <p>لا توجد أدوية في المخزون</p>
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الاسم</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الكمية</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحد الأدنى</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحالة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الموقع</th>
                                                        <th className="px-4 py-3 text-center text-xs font-medium text-text-muted">إجراءات</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {medicineItems.map((item) => (
                                                        <tr key={item.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{item.name}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">
                                                                {item.quantity.toLocaleString("ar-IQ")} {item.unit}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted tabular-nums">
                                                                {item.minThreshold.toLocaleString("ar-IQ")}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <StatusBadge status={item.status} />
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">{item.location}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "in")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-green-500 transition-colors"
                                                                    >
                                                                        <ArrowUpCircle size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleOpenMovementForm(item, "out")}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-red-500 transition-colors"
                                                                    >
                                                                        <ArrowDownCircle size={16} />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Movements Tab */}
                        {activeTab === 'movements' && (
                            <div className="space-y-6">
                                {/* Filters */}
                                <section className="p-4 rounded-2xl bg-surface border border-border">
                                    <div className="flex flex-wrap items-center gap-4">
                                        <Filter size={16} className="text-text-muted" />
                                        <select
                                            value={movementFilterType}
                                            onChange={(e) => setMovementFilterType(e.target.value as MovementType | "")}
                                            className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        >
                                            <option value="">جميع الحركات</option>
                                            <option value="in">وارد</option>
                                            <option value="out">صادر</option>
                                            <option value="adjustment">تسوية</option>
                                        </select>
                                        <select
                                            value={movementFilterItemType}
                                            onChange={(e) => setMovementFilterItemType(e.target.value as InventoryItemType | "")}
                                            className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        >
                                            <option value="">جميع الأنواع</option>
                                            <option value="feed">علف</option>
                                            <option value="medicine">دواء</option>
                                        </select>
                                        <input
                                            type="date"
                                            value={movementDateFrom}
                                            onChange={(e) => setMovementDateFrom(e.target.value)}
                                            className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        />
                                        <input
                                            type="date"
                                            value={movementDateTo}
                                            onChange={(e) => setMovementDateTo(e.target.value)}
                                            className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        />
                                        {(movementFilterType || movementFilterItemType || movementDateFrom || movementDateTo) && (
                                            <button
                                                onClick={clearMovementFilters}
                                                className="flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
                                            >
                                                <RotateCcw size={12} />
                                                إعادة ضبط
                                            </button>
                                        )}
                                        <button
                                            onClick={() => exportMovementsToCSV(filteredMovements)}
                                            className="mr-auto flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                            style={{ color: accent, border: `1px solid ${accent}30` }}
                                        >
                                            <Download size={16} />
                                            تصدير
                                        </button>
                                    </div>
                                </section>

                                {/* Movements Table */}
                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {filteredMovements.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">
                                            <History size={48} className="mx-auto mb-4 opacity-30" />
                                            <p>لا توجد تحركات مسجلة</p>
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">التاريخ</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">العنصر</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النوع</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحركة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الكمية</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الرصيد</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الوجهة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">المسؤول</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {filteredMovements.map((movement) => (
                                                        <tr key={movement.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm text-text-muted">
                                                                {new Date(movement.createdAt).toLocaleString("ar-IQ")}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{movement.itemName}</td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">
                                                                {movement.itemType === "feed" ? "علف" : "دواء"}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <MovementTypeBadge type={movement.movementType} />
                                                            </td>
                                                            <td className={`px-4 py-3 text-sm tabular-nums ${movement.quantityDelta > 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                {movement.quantityDelta > 0 ? '+' : ''}{movement.quantityDelta}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">
                                                                {movement.quantityAfter}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">
                                                                {movement.fieldName && (
                                                                    <span className="block">{movement.fieldName}</span>
                                                                )}
                                                                {movement.cycleName && (
                                                                    <span className="block text-xs">{movement.cycleName}</span>
                                                                )}
                                                                {!movement.fieldName && !movement.cycleName && movement.toDestination}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted">{movement.operator}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Alerts Tab */}
                        {activeTab === 'alerts' && (
                            <div className="space-y-6">
                                <h2 className="text-lg font-medium text-text-primary">تنبيهات المخزون</h2>
                                {alerts.length === 0 ? (
                                    <div className="text-center py-16 text-text-muted">
                                        <CheckCircle2 size={48} className="mx-auto mb-4 text-green-500 opacity-50" />
                                        <p>لا توجد تنبيهات - المخزون في حالة جيدة</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-4">
                                        {alerts.map((alert) => (
                                            <div
                                                key={alert.itemId}
                                                className={`p-4 rounded-2xl border ${alert.status === 'critical'
                                                    ? 'bg-red-500/5 border-red-500/30'
                                                    : 'bg-text-muted/5 border-border'
                                                    }`}
                                            >
                                                <div className="flex items-start justify-between">
                                                    <div className="flex items-center gap-3">
                                                        {alert.status === 'critical' ? (
                                                            <AlertCircle size={24} className="text-red-500" />
                                                        ) : (
                                                            <AlertTriangle size={24} className="text-text-secondary" />
                                                        )}
                                                        <div>
                                                            <h3 className="font-medium text-text-primary">{alert.itemName}</h3>
                                                            <p className="text-sm text-text-muted">
                                                                {alert.itemType === "feed" ? "علف" : "دواء"} - {alert.location}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-left">
                                                        <div className={`text-2xl font-bold tabular-nums ${alert.status === 'critical' ? 'text-red-500' : 'text-text-secondary'}`}>
                                                            {alert.quantity.toLocaleString("ar-IQ")}
                                                        </div>
                                                        <div className="text-xs text-text-muted">
                                                            من {alert.minThreshold.toLocaleString("ar-IQ")}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="mt-3 flex items-center gap-2">
                                                    <StatusBadge status={alert.status} />
                                                    <button
                                                        onClick={() => {
                                                            const item = items.find((i) => i.id === alert.itemId);
                                                            if (item) handleOpenMovementForm(item, "in");
                                                        }}
                                                        className="mr-auto text-sm px-3 py-1 rounded-lg bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
                                                    >
                                                        توريد عاجل
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </main>

            {/* Item Form Modal */}
            {showItemForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border shadow-2xl">
                        <div className="flex items-center justify-between p-4 border-b border-border">
                            <h2 className="text-lg font-bold text-text-primary">
                                {editItemId ? 'تعديل عنصر' : 'إضافة عنصر جديد'}
                            </h2>
                            <button
                                onClick={handleCloseItemForm}
                                className="p-2 rounded-lg hover:bg-white/5 text-text-muted transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitItem} className="p-4 space-y-4">
                            {formErrors.find((e) => e.field === "general") && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
                                    {formErrors.find((e) => e.field === "general")?.message}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">النوع *</label>
                                    <select
                                        value={itemForm.type}
                                        onChange={(e) => setItemForm((s) => ({ ...s, type: e.target.value as InventoryItemType }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر النوع</option>
                                        <option value="feed">علف</option>
                                        <option value="medicine">دواء</option>
                                    </select>
                                    {formErrors.find((e) => e.field === "type") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "type")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الوحدة *</label>
                                    <input
                                        type="text"
                                        value={itemForm.unit}
                                        onChange={(e) => setItemForm((s) => ({ ...s, unit: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        placeholder="كغ، لتر، قطعة..."
                                    />
                                    {formErrors.find((e) => e.field === "unit") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "unit")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">الاسم *</label>
                                <input
                                    type="text"
                                    value={itemForm.name}
                                    onChange={(e) => setItemForm((s) => ({ ...s, name: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    placeholder="اسم العنصر"
                                />
                                {formErrors.find((e) => e.field === "name") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "name")?.message}
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الكمية *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={itemForm.quantity}
                                        onChange={(e) => setItemForm((s) => ({ ...s, quantity: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0"
                                    />
                                    {formErrors.find((e) => e.field === "quantity") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "quantity")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الحد الأدنى *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={itemForm.minThreshold}
                                        onChange={(e) => setItemForm((s) => ({ ...s, minThreshold: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0"
                                    />
                                    {formErrors.find((e) => e.field === "minThreshold") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "minThreshold")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">موقع التخزين *</label>
                                <input
                                    type="text"
                                    value={itemForm.location}
                                    onChange={(e) => setItemForm((s) => ({ ...s, location: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    placeholder="مثال: مستودع أ، رف 3"
                                />
                                {formErrors.find((e) => e.field === "location") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "location")?.message}
                                    </span>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">ملاحظات</label>
                                <textarea
                                    value={itemForm.notes}
                                    onChange={(e) => setItemForm((s) => ({ ...s, notes: e.target.value }))}
                                    rows={3}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 resize-none"
                                    placeholder="أي ملاحظات إضافية..."
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                                <button
                                    type="button"
                                    onClick={handleCloseItemForm}
                                    className="px-4 py-2 rounded-xl text-sm font-medium text-text-muted hover:text-text-primary hover:bg-white/5 transition-colors"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                                    style={{ background: accent }}
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    {editItemId ? 'حفظ التعديلات' : 'إضافة العنصر'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Movement Form Modal */}
            {showMovementForm && selectedItemForMovement && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border shadow-2xl">
                        <div className="flex items-center justify-between p-4 border-b border-border">
                            <h2 className="text-lg font-bold text-text-primary">
                                {movementForm.movementType === 'in' ? 'إضافة مخزون' :
                                    movementForm.movementType === 'out' ? 'صرف مخزون' : 'حركة مخزون'}
                            </h2>
                            <button
                                onClick={handleCloseMovementForm}
                                className="p-2 rounded-lg hover:bg-white/5 text-text-muted transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitMovement} className="p-4 space-y-4">
                            {formErrors.find((e) => e.field === "general") && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
                                    {formErrors.find((e) => e.field === "general")?.message}
                                </div>
                            )}

                            <div className="p-3 rounded-xl bg-bg-primary border border-border">
                                <div className="text-xs text-text-muted mb-1">العنصر</div>
                                <div className="font-medium text-text-primary">{selectedItemForMovement.name}</div>
                                <div className="text-sm text-text-muted">
                                    الرصيد الحالي: {selectedItemForMovement.quantity.toLocaleString("ar-IQ")} {selectedItemForMovement.unit}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">نوع الحركة *</label>
                                    <select
                                        value={movementForm.movementType}
                                        onChange={(e) => setMovementForm((s) => ({ ...s, movementType: e.target.value as MovementType }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر النوع</option>
                                        <option value="in">وارد (إضافة)</option>
                                        <option value="out">صادر (صرف)</option>
                                        <option value="adjustment">تسوية</option>
                                    </select>
                                    {formErrors.find((e) => e.field === "movementType") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "movementType")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الكمية *</label>
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={movementForm.quantityDelta}
                                        onChange={(e) => setMovementForm((s) => ({ ...s, quantityDelta: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0"
                                    />
                                    {formErrors.find((e) => e.field === "quantityDelta") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "quantityDelta")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {movementForm.movementType === 'out' && (
                                <>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs text-text-muted mb-1.5">الحقل (اختياري)</label>
                                            <select
                                                value={movementForm.fieldId}
                                                onChange={(e) => setMovementForm((s) => ({ ...s, fieldId: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                            >
                                                <option value="">اختر الحقل</option>
                                                {fields.map((f) => (
                                                    <option key={f.id} value={f.id}>{f.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs text-text-muted mb-1.5">الدورة (اختياري)</label>
                                            <select
                                                value={movementForm.cycleId}
                                                onChange={(e) => setMovementForm((s) => ({ ...s, cycleId: e.target.value }))}
                                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                            >
                                                <option value="">اختر الدورة</option>
                                                {MOCK_CYCLES.map((c) => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1.5">الوجهة/الغرض</label>
                                        <input
                                            type="text"
                                            value={movementForm.toDestination}
                                            onChange={(e) => setMovementForm((s) => ({ ...s, toDestination: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                            placeholder="مثال: استهلاك يومي، علاج..."
                                        />
                                    </div>
                                </>
                            )}

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">المسؤول *</label>
                                <input
                                    type="text"
                                    value={movementForm.operator}
                                    onChange={(e) => setMovementForm((s) => ({ ...s, operator: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    placeholder="اسم المسؤول عن العملية"
                                />
                                {formErrors.find((e) => e.field === "operator") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "operator")?.message}
                                    </span>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">ملاحظات</label>
                                <textarea
                                    value={movementForm.notes}
                                    onChange={(e) => setMovementForm((s) => ({ ...s, notes: e.target.value }))}
                                    rows={3}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 resize-none"
                                    placeholder="أي ملاحظات إضافية..."
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                                <button
                                    type="button"
                                    onClick={handleCloseMovementForm}
                                    className="px-4 py-2 rounded-xl text-sm font-medium text-text-muted hover:text-text-primary hover:bg-white/5 transition-colors"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                                    style={{ background: accent }}
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    تنفيذ الحركة
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
