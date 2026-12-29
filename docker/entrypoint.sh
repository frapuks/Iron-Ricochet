#!/bin/sh
set -eu

# Apply pending migrations, then start the app.
cd /app
node scripts/migrate.mjs
exec node server.js
