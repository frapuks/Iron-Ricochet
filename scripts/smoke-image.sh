#!/usr/bin/env bash
# Starts a built app image with an empty database and checks that it really works on its platform.
# Usage: scripts/smoke-image.sh <image> <platform>   (CONTAINER_ENGINE=podman to use Podman)
set -euo pipefail

IMAGE="${1:?image missing}"
PLATFORM="${2:?platform missing}"
ENGINE="${CONTAINER_ENGINE:-docker}"
NAME="ricochet-smoke-$$"
TIMEOUT_S=300 # emulated platforms are slow

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then "$ENGINE" logs "$NAME-app" 2>&1 | tail -n 50 >&2 || true; fi
  "$ENGINE" rm -f -v "$NAME-app" "$NAME-db" >/dev/null 2>&1 || true
  "$ENGINE" network rm "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() { echo "smoke-image: $1" >&2; exit 1; }
in_app() { "$ENGINE" exec "$NAME-app" "$@"; }

"$ENGINE" network create "$NAME" >/dev/null
"$ENGINE" run -d --name "$NAME-db" --network "$NAME" --network-alias db \
  -e POSTGRES_USER=ricochet -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=ricochet \
  docker.io/library/postgres:17-alpine >/dev/null
for _ in $(seq 60); do
  # Over TCP: the temporary server of the first start only listens on its socket.
  "$ENGINE" exec "$NAME-db" pg_isready -q -h 127.0.0.1 -U ricochet && break
  sleep 1
done

"$ENGINE" run -d --name "$NAME-app" --network "$NAME" --platform "$PLATFORM" \
  -e DATABASE_URL=postgresql://ricochet:smoke@db:5432/ricochet \
  -e APP_URL=http://127.0.0.1:3000 -e SCHEDULER_DISABLED=1 \
  "$IMAGE" >/dev/null

HEALTH='fetch("http://127.0.0.1:3000/api/health").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
deadline=$((SECONDS + TIMEOUT_S))
until in_app node -e "$HEALTH" 2>/dev/null; do
  [ "$("$ENGINE" inspect -f '{{.State.Running}}' "$NAME-app")" = "true" ] || fail "the app stopped"
  [ "$SECONDS" -lt "$deadline" ] || fail "no healthy answer after ${TIMEOUT_S}s"
  sleep 2
done

# Pages, a generated image, password hashing, French dates and outgoing TLS certificates.
in_app node -e '
const assert = require("node:assert/strict");
const { scryptSync } = require("node:crypto");
(async () => {
  const get = (path) => fetch("http://127.0.0.1:3000" + path);
  const home = await get("/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Ricochet/);
  assert.equal((await get("/login")).status, 200);
  const icon = await get("/icon/192");
  assert.equal(icon.status, 200);
  assert.equal(icon.headers.get("content-type"), "image/png");
  assert.equal(scryptSync("x", "salt", 64, { N: 16384, r: 8, p: 1 }).length, 64);
  const date = new Date("2026-07-14T22:30:00Z");
  assert.equal(date.toLocaleString("fr", { dateStyle: "long", timeZone: "Europe/Paris" }), "15 juillet 2026");
  assert.ok(require("node:tls").getCACertificates("default").length > 0);
  console.log("smoke-image: OK on " + process.arch + ", Node " + process.version);
})().catch((error) => { console.error(error); process.exit(1); });
'
"$ENGINE" restart "$NAME-app" >/dev/null
deadline=$((SECONDS + TIMEOUT_S))
until in_app node -e "$HEALTH" 2>/dev/null; do
  [ "$SECONDS" -lt "$deadline" ] || fail "not healthy after a restart"
  sleep 2
done
echo "smoke-image: OK after a restart"
