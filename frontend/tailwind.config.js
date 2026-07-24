/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        green: {
          50: '#F9F9F7',
          100: '#CCE3DA',
          400: '#929B1A',
          600: '#0B6C00',
          900: '#0B6C00',
        },
        magenta: {
          400: '#FF4AB0',
        },
        cream: '#F9F9F7',
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Source Code Pro"', 'monospace'],
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.75rem',
      },
    },
  },
  plugins: [],
}
