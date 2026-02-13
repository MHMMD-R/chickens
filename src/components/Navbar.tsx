import { Menu } from 'lucide-react';


export function Navbar() {
    return (
        <nav className="fixed top-0 w-full z-50 bg-primary/95 backdrop-blur-sm border-b border-primary-light/20 text-offwhite">
            <div className="container mx-auto px-6 h-20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-accent rounded-sm flex items-center justify-center">
                        <span className="text-primary font-bold text-xl">A</span>
                    </div>
                    <span className="text-xl font-bold tracking-tight">Avian<span className="text-accent">OS</span></span>
                </div>

                <div className="hidden md:flex items-center gap-8">
                    <a href="#" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">Platform</a>
                    <a href="#" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">Solutions</a>
                    <a href="#" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">Resources</a>
                    <a href="#" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">Company</a>
                </div>

                <div className="flex items-center gap-4">
                    <button className="hidden md:block text-sm font-medium text-white hover:text-accent transition-colors">
                        Log In
                    </button>
                    <button className="bg-accent text-primary-dark font-semibold px-4 py-2 rounded text-sm hover:bg-accent-light transition-colors">
                        Request Demo
                    </button>
                    <button className="md:hidden text-white">
                        <Menu size={24} />
                    </button>
                </div>
            </div>
        </nav>
    );
}
