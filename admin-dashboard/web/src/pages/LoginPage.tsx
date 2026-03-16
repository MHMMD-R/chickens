/**
 * Login Page with email/password authentication
 * Arabic/RTL support
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Input } from "../components/ui/Input";

export function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const { login, error } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            await login({ email, password });
            navigate("/app");
        } catch {
            // Error is handled by auth context
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-background font-sans">
            <div className="w-full max-w-[400px] p-10 bg-surface border border-border rounded-lg shadow-sm">
                <h1 className="text-text-primary text-2xl font-semibold mb-2 text-center">
                    تسجيل الدخول
                </h1>
                <p className="text-text-muted text-sm mb-8 text-center">
                    لوحة إدارة المزارع
                </p>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-2">
                        <label className="block text-text-secondary text-sm font-medium">
                            البريد الإلكتروني
                        </label>
                        <Input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="block text-text-secondary text-sm font-medium">
                            كلمة المرور
                        </label>
                        <Input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && (
                        <div className="p-3 bg-danger/10 border border-danger/30 rounded-md text-danger text-sm">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full flex justify-center py-3 bg-primary text-white rounded-md text-sm font-semibold hover:bg-primary-hover disabled:opacity-70 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        {isLoading ? "جاري الدخول..." : "دخول"}
                    </button>
                </form>
            </div>
        </div>
    );
}
