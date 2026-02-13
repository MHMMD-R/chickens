import { PageLayout } from '../PageLayout';

export function FlockMgmtPage() {
    return (
        <PageLayout title="إدارة القطيع" showBack={true}>
            <div className="space-y-6">
                {/* Active Flocks List */}
                <div className="bg-surface rounded-xl border border-surfaceHighlight overflow-hidden">
                    <div className="p-6 border-b border-surfaceHighlight flex justify-between items-center">
                        <h3 className="text-xl font-bold text-white">القطعان النشطة</h3>
                        <button className="bg-primary hover:bg-primary-hover text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors">
                            إضافة قطيع جديد
                        </button>
                    </div>

                    <div className="divide-y divide-surfaceHighlight">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="p-6 flex items-center justify-between hover:bg-surfaceHighlight/20 transition-colors">
                                <div>
                                    <div className="text-lg font-bold text-white mb-1">قطيع #20{i}</div>
                                    <div className="text-sm text-text-secondary">عنبر {String.fromCharCode(65 + i)} • العمر: {10 * i} يوم</div>
                                </div>
                                <div className="text-primary font-bold text-lg">
                                    {12000 - (i * 50)} طير
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-surface p-6 rounded-xl border border-surfaceHighlight">
                        <div className="text-text-muted text-sm mb-2">إجمالي الطيور</div>
                        <div className="text-3xl font-bold text-white">35,450</div>
                    </div>
                    <div className="bg-surface p-6 rounded-xl border border-surfaceHighlight">
                        <div className="text-text-muted text-sm mb-2">متوسط النفوق</div>
                        <div className="text-3xl font-bold text-success">0.4%</div>
                    </div>
                    <div className="bg-surface p-6 rounded-xl border border-surfaceHighlight">
                        <div className="text-text-muted text-sm mb-2">معدل التحويل (FCR)</div>
                        <div className="text-3xl font-bold text-primary">1.45</div>
                    </div>
                </div>
            </div>
        </PageLayout>
    );
}
