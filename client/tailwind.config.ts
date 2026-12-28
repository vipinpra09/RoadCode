import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        condensed: ['Barlow Condensed', 'Plus Jakarta Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        navy: {
          950: '#070E23',
          900: '#0B1530',
          800: '#14224A',
          700: '#1E3166',
        },
      },
      boxShadow: {
        soft: '0 10px 28px -22px rgba(10, 38, 24, 0.22), 0 1px 3px rgba(10, 38, 24, 0.05)',
        elevated: '0 18px 40px -24px rgba(10, 38, 24, 0.30), 0 4px 12px -6px rgba(10, 38, 24, 0.12)',
      },
    },
  },
  plugins: [],
};

export default config;
