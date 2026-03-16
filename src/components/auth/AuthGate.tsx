import { useEffect, useState } from 'react';
import { subscribeAuthState, type AuthState, signOutCurrentUser } from '../../lib/data/auth';
import { LoginForm } from './LoginForm';
import { Loader2, AlertCircle, LogOut } from 'lucide-react';

interface AuthGateProps {
    children: React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
    const [authState, setAuthState] = useState<AuthState>({
        user: null,
        claims: null,
        activeFarmId: null,
        loading: true
    });

    useEffect(() => {
        return subscribeAuthState((state) => {
            setAuthState(state);
        });
    }, []);

    if (authState.loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
            </div>
        );
    }

    if (!authState.user) {
        return <LoginForm />;
    }

    if (!authState.activeFarmId) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background p-4 text-center">
                <div className="max-w-md w-full bg-surface p-8 rounded-2xl border border-border space-y-6">
                    <div className="mx-auto w-16 h-16 bg-warning/10 rounded-full flex items-center justify-center">
                        <AlertCircle className="w-8 h-8 text-warning" />
                    </div>
                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold text-text-primary">لا توجد مزرعة متاحة</h2>
                        <p className="text-text-secondary">
                            حسابك لا يملك صلاحية الوصول إلى أي مزارع نشطة. يرجى التواصل مع الإدارة.
                        </p>
                    </div>
                    <button
                        onClick={() => signOutCurrentUser()}
                        className="w-full py-3 bg-surface-elevated border border-border text-text-primary rounded-xl hover:bg-border transition-colors flex items-center justify-center gap-2"
                    >
                        <LogOut className="w-5 h-5" />
                        تسجيل الخروج
                    </button>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
