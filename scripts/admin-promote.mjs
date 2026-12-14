// Usage: npm run admin:promote -- <email>
import pg from "pg";

const raw = process.argv[2];
if (!raw) {
  console.error("Usage: npm run admin:promote -- <email>");
  process.exit(2);
}
const email = raw.trim().toLowerCase();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
let code = 0;
try {
  await client.connect();
  const result = await client.query("UPDATE users SET role = 'ADMIN' WHERE email = $1 RETURNING id", [email]);
  if (result.rowCount === 0) {
    console.error("No account with this email.");
    code = 1;
  } else {
    console.log(`${email} is now admin.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  code = 1;
} finally {
  await client.end().catch(() => {});
}
process.exit(code);
