import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#101828",
        sand: "#f4efe4",
        clay: "#cf6f46",
        pine: "#134e4a",
        mist: "#e8eef2",
        border: "#d8d1c5"
      },
      fontFamily: {
        sans: ["'IBM Plex Sans'", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Fraunces'", "'IBM Plex Sans'", "serif"]
      },
      boxShadow: {
        panel: "0 10px 40px rgba(16, 24, 40, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
