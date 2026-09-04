/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Warm ink / paper editorial palette
        ink: '#1C1917',          // headings, heavy text (stone-900 warm)
        body: '#44403C',         // body text (stone-700)
        muted: '#78716C',        // meta / muted text (stone-500)
        paper: '#FBF9F5',        // app canvas (warm parchment)
        parchment: '#F7F5F0',    // secondary wash
        wash: '#F3EFEA',         // sidebar / secondary wash
        pill: '#EFEAE2',         // pill navigation bg
        hairline: '#E7E2DA',     // subtle 1px borders
        accent: '#2B2824',       // primary ink accent (buttons)
        terracotta: '#C25E3E',   // signature accent (chips, links)
        // Compliance semantics
        amber: {
          100: '#FEF3C7',
          800: '#92400E',
        },
        sage: {
          50: '#ECFDF5',
          700: '#065F46',
        },
      },
      fontFamily: {
        serif: ['"Newsreader"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.25rem',
        '4xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 3px rgba(28,25,23,0.02)',
        cardHover: '0 2px 8px rgba(28,25,23,0.05)',
        soft: '0 1px 2px rgba(28,25,23,0.04)',
      },
      letterSpacing: {
        tightest: '-0.02em',
      },
    },
  },
  plugins: [],
}
