#!/bin/sh
set -eu

# Apply pending migrations (the Prisma CLI lives in /app/migrate), then start the app.
cd /app/migrate
node node_modules/prisma/build/index.js migrate deploy

cd /app
exec node server.js
