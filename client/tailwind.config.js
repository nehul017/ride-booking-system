/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#101828',
        mist: '#f4f6f8',
        line: '#e7e9ee',
        tide: '#0f766e',
      },
      fontFamily: {
        sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 10px 40px rgba(16, 24, 40, 0.08)',
      },
    },
  },
  plugins: [],
};
