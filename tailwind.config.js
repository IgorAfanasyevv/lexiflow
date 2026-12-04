/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        coral: {
          50: '#fff4f1',
          100: '#ffe4dc',
          200: '#ffc9b9',
          300: '#ffa58c',
          400: '#fb8268',
          500: '#f2634a',
          600: '#dc4a31',
          700: '#b83a25',
          800: '#952f20',
          900: '#7a2a1e',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -12px rgba(15, 23, 42, 0.12)',
        card: '0 1px 3px rgba(15, 23, 42, 0.08), 0 10px 24px -12px rgba(15, 23, 42, 0.18)',
      },
      keyframes: {
        pop: {
          '0%': { transform: 'scale(0.96)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-6px)' },
          '75%': { transform: 'translateX(6px)' },
        },
      },
      animation: {
        pop: 'pop 180ms ease-out',
        shake: 'shake 260ms ease-in-out',
      },
    },
  },
  plugins: [],
};
