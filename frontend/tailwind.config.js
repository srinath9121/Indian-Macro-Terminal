/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: ['selector', '[data-theme]'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-base)',
        surface: 'var(--bg-card)',
        'surface-hover': 'var(--bg-card-hover)',
        'surface-inset': 'var(--bg-inset)',
        'border-default': 'var(--border-default)',
        'border-subtle': 'var(--border-subtle)',
        'text-main': 'var(--text-primary)',
        'text-primary': 'var(--text-primary)',
        'text-muted': 'var(--text-muted)',
        'text-secondary': 'var(--text-secondary)',
        'brand-primary': 'var(--accent-primary)',
        'accent-primary': 'var(--accent-primary)',
        'accent-teal': 'var(--accent-teal)',
        'accent-blue': 'var(--accent-blue)',
        'market-bullish': 'var(--accent-green)',
        'market-bullish-bg': 'var(--badge-green-bg)',
        'market-bearish': 'var(--accent-red)',
        'market-bearish-bg': 'var(--badge-red-bg)',
        'market-neutral': 'var(--accent-amber)',
        'market-neutral-bg': 'var(--badge-amber-bg)',
      },
      borderRadius: {
        card: '4px',
        pill: '9999px',
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
}
