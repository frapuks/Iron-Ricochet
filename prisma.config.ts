import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` does not connect, but the config still needs a URL: fall back
// to a placeholder so install, lint, typecheck and build work without a database.
const url =
  process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});
