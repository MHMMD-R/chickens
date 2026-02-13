import { Warehouse, Users, Zap, Ruler } from 'lucide-react';
import { useNavigation } from '../../lib/navigation';
import { PageLayout } from '../PageLayout';

export function FarmMgmtPage() {
    const { navigateTo } = useNavigation();

    return (
        <PageLayout title="إدارة المزرعة" showBack={true}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Sub-section Cards */}
                <button
                    onClick={() => navigateTo('FLOCK_MGMT')}
                    className="bg-surface p-8 rounded-xl border border-surfaceHighlight hover:border-primary transition-colors text-right group"
                >
                    <div className="bg-surfaceHighlight w-12 h-12 rounded-lg flex items-center justify-center mb-4 group-hover:text-primary transition-colors text-white">
                        <Warehouse size={24} />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">إدارة القطيع</h3>
                    <p className="text-text-secondary">متابعة القطعان النشطة، الأداء، والسجلات التاريخية.</p>
                </button>

                <button className="bg-surface p-8 rounded-xl border border-surfaceHighlight hover:border-primary transition-colors text-right group">
                    <div className="bg-surfaceHighlight w-12 h-12 rounded-lg flex items-center justify-center mb-4 group-hover:text-primary transition-colors text-white">
                        <Ruler size={24} />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">السعة والمرافق</h3>
                    <p className="text-text-secondary">إدارة العنابر، المستودعات، والبنية التحتية.</p>
                </button>

                <button className="bg-surface p-8 rounded-xl border border-surfaceHighlight hover:border-primary transition-colors text-right group">
                    <div className="bg-surfaceHighlight w-12 h-12 rounded-lg flex items-center justify-center mb-4 group-hover:text-primary transition-colors text-white">
                        <Users size={24} />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">الموظفون</h3>
                    <p className="text-text-secondary">جدول الورديات، المهام، والصلاحيات.</p>
                </button>

                <button className="bg-surface p-8 rounded-xl border border-surfaceHighlight hover:border-primary transition-colors text-right group">
                    <div className="bg-surfaceHighlight w-12 h-12 rounded-lg flex items-center justify-center mb-4 group-hover:text-primary transition-colors text-white">
                        <Zap size={24} />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">استهلاك الطاقة</h3>
                    <p className="text-text-secondary">مراقبة المولدات، الكهرباء، والوقود.</p>
                </button>
            </div>
        </PageLayout>
    );
}
