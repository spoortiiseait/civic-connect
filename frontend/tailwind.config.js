/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          700: '#16355C',
          800: '#122B4B',
          900: '#0F2744',
          950: '#091A2F',
        },
        civic: {
          50: '#f0f5fc',
          100: '#dce8f8',
          200: '#bfd6f2',
          300: '#92bae9',
          400: '#5e96dc',
          500: '#3574ce',
          600: '#1d5fd6',
          700: '#1a4eb0',
          800: '#18418e',
          900: '#0f2744',
        },
        tealcivic: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0f766e',
          700: '#115e59',
        },
      },
      boxShadow: {
        soft: '0 8px 28px -8px rgba(15, 39, 68, 0.12)',
        card: '0 2px 12px -2px rgba(15, 23, 42, 0.06)',
      },
    },
  },
  plugins: [],
};
