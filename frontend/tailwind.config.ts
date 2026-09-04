import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: '#0F172A',
        'slate-dark': '#1E293B',
        'slate-card': '#334155',
        'accent-blue': '#3B82F6',
        'highlight-green': '#BBF7D0',
        'highlight-yellow': '#FEF08A',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['Consolas', 'Monaco', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
