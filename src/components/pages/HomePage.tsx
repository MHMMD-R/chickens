import { Bird, Home, Activity, FileText, Settings, LayoutGrid } from 'lucide-react';
import { useNavigation } from '../../lib/navigation';
import { NavCard } from '../NavCard';

export function HomePage() {
    const { navigateTo } = useNavigation();

    return (
        <div className="min-h-screen bg-background p-12 flex flex-col items-center justify-center">
            <div className="text-center mb-16">
                <h1 className="text-6xl font-bold font-serif text-white mb-4">نظام إدارة المزرعة</h1>
                <p className="text-xl text-text-secondary">مرحباً بك في لوحة تحكم AvianOS</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 w-full max-w-6xl">
                <NavCard
                    title="إدارة المزرعة"
                    icon={Home}
                    onClick={() => navigateTo('FARM_MGMT')}
                    color="text-primary"
                />
                <NavCard
                    title="صحة القطيع"
                    icon={Activity}
                    onClick={() => navigateTo('HEALTH')}
                    color="text-success"
                />
                <NavCard
                    title="العلف والمياه"
                    icon={LayoutGrid}
                    onClick={() => navigateTo('FEED')}
                    color="text-warning"
                />
                <NavCard
                    title="البيئة"
                    icon={Bird}
                    onClick={() => navigateTo('ENV')}
                    color="text-info"
                />
                <NavCard
                    title="التقارير"
                    icon={FileText}
                    onClick={() => navigateTo('REPORTS')}
                    color="text-text-secondary"
                />
                <NavCard
                    title="الإعدادات"
                    icon={Settings}
                    onClick={() => navigateTo('SETTINGS')}
                    color="text-text-muted"
                />
            </div>
        </div>
    );
}
