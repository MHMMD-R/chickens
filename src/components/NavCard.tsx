import type { LucideIcon } from 'lucide-react';

interface NavCardProps {
    title: string;
    icon: LucideIcon;
    onClick: () => void;
    color?: string; // Optional accent color class
}

export function NavCard({ title, icon: Icon, onClick, color = "text-primary" }: NavCardProps) {
    return (
        <button
            onClick={onClick}
            className="bg-surface border border-surfaceHighlight p-8 rounded-2xl flex flex-col items-center justify-center gap-6 hover:border-primary hover:bg-surfaceHighlight/50 transition-all group h-64 w-full text-center"
        >
            <div className={`p-6 rounded-full bg-surfaceHighlight group-hover:bg-primary/10 transition-colors ${color}`}>
                <Icon size={48} />
            </div>
            <span className="text-2xl font-bold text-white group-hover:text-primary transition-colors">{title}</span>
        </button>
    );
}
