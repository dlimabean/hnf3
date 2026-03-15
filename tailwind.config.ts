import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        felt: "#0f5132",
        brass: "#c8a96b",
        ink: "#102218",
        cream: "#f8f1df",
      },
      boxShadow: {
        card: "0 10px 25px rgba(0, 0, 0, 0.18)",
      },
    },
  },
  plugins: [],
};

export default config;

