import { defineConfig } from "astro/config";
import node from "@astrojs/node";

export default defineConfig({
  // Pages read PostgreSQL at request time; API routes need SSR output.
  output: "server",
  adapter: node({ mode: "standalone" }),
  // слушаем на всех интерфейсах — контейнер пробрасывает 127.0.0.1:3001 -> 4321
  server: { host: true, port: 4321 },
  devToolbar: { enabled: false },
});
