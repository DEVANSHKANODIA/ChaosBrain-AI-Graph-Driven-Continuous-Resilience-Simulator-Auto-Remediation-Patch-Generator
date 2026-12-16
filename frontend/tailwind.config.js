/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0b0d0f",
        panel: "#15191d",
        panel2: "#1b2025",
        accent: "#d69a42",
        good: "#69a985",
        warn: "#d6a04d",
        bad: "#c96c68",
      },
    },
  },
  plugins: [],
}
