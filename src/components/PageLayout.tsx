import { ArrowRight } from 'lucide-react';
import { useNavigation } from '../lib/navigation';

interface PageLayoutProps {
    title: string;
    children: React.ReactNode;
    showBack?: boolean;
}

export function PageLayout({ title, children, showBack = true }: PageLayoutProps) {
    const { goBack } = useNavigation();

    return (
        <div className="min-h-screen bg-background text-text-primary p-8">
            <div className="max-w-6xl mx-auto">
                <header className="flex items-center gap-4 mb-12">
                    {showBack && (
                        <button
                            onClick={goBack}
                            className="p-3 rounded-full bg-surfaceHighlight hover:bg-primary/20 hover:text-primary transition-colors"
                        >
                            <ArrowRight size={24} />
                        </button>
                    )}
                    <h1 className="text-4xl font-bold font-serif text-primary">{title}</h1>
                </header>

                <main className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {children}
                </main>
            </div>
        </div>
    );
}
