/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                background: "#09090b", // Zinc 950
                surface: "#18181b",    // Zinc 900
                surfaceHighlight: "#27272a", // Zinc 800
                text: {
                    primary: "#f4f4f5", // Zinc 100
                    secondary: "#a1a1aa", // Zinc 400
                    muted: "#52525b", // Zinc 600
                },
                primary: {
                    DEFAULT: "#f97316", // Orange 500
                    hover: "#ea580c",   // Orange 600
                    light: "#fdba74",   // Orange 300
                },
                success: "#10b981", // Emerald 500
                warning: "#f59e0b", // Amber 500
                danger: "#ef4444",  // Red 500
                info: "#3b82f6",    // Blue 500
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
                serif: ['Playfair Display', 'serif'],
            },
            backgroundImage: {
                'hero-pattern': "url('/noise.png')", // We can use a CSS radial gradient instead for now
                'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
            }
        },
    },
    plugins: [],
}
