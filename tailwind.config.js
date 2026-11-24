/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Halal Shodai palette from the logo (kept in sync with the storefront theme)
        brand: {
          50: '#eef7f1',
          100: '#d5ecdc',
          200: '#aed8bc',
          300: '#7bbd94',
          400: '#47996a',
          500: '#237d4c',
          600: '#136a3a',
          700: '#10582f',
          800: '#0f4728',
          900: '#0d3a22',
          950: '#062014',
        },
        earth: {
          50: '#faf6f0',
          100: '#f2e9da',
          200: '#e4d1b3',
          300: '#d3b385',
          400: '#c39461',
          500: '#b67e4b',
          600: '#a0663f',
          700: '#854f36',
          800: '#6d4131',
          900: '#5a372b',
        },
        honey: { 400: '#e7bb45', 500: '#dda91f', 600: '#c4921a' },
        cream: '#fbf7ee',
      },
      fontFamily: {
        sans: ['"Hind Siliguri"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 16, 0.04), 0 4px 16px rgba(16, 24, 16, 0.05)',
      },
    },
  },
  plugins: [],
};
