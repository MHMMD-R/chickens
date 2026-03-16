/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                background: "#0B0C0E",
                surface: {
                    DEFAULT: "#14181D",
                    elevated: "#1A1F25",
                },
                border: {
                    DEFAULT: "#232A31",
                    hover: "#3A4552",
                },
                primary: {
                    DEFAULT: "#F28B1A", // Accent
                    hover: "#E07A10",
                },
                text: {
                    primary: "#F2F4F7",
                    secondary: "#C5CBD3",
                    muted: "#7A8494",
                },
                success: "#26C281",
                warning: "#F4B740",
                danger: "#F05454",
                info: "#5B9CF6",
            },
            borderRadius: {
                'none': '0px',
                'sm': '2px',    // Sharper
                'md': '4px',    // Sharper
                'lg': '6px',
                'xl': '8px',
                '2xl': '12px',
            },
            fontFamily: {
                sans: ['"IBM Plex Sans Arabic"', '"Tajawal"', 'system-ui', 'sans-serif'],
            },
        },
    },
    plugins: [],
}
