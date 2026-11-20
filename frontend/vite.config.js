import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Vitest: os motores (antigolpe, mentoria) e o progresso são JS puro, sem DOM.
  test: { environment: "node" },
});
