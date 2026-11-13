#!/usr/bin/env bash
set -Eeuo pipefail

pids=()
cleanup() {
    trap - EXIT TERM INT
    if [ "${#pids[@]}" -gt 0 ]; then
        kill -TERM "${pids[@]}" 2>/dev/null || true
        wait "${pids[@]}" 2>/dev/null || true
    fi
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

nginx -t

PORT=3001 HOST=127.0.0.1 node /app/backend/dist/main.js &
pids+=("$!")
NITRO_PORT=3000 NITRO_HOST=127.0.0.1 node /app/frontend/.output/server/index.mjs &
pids+=("$!")

ready=false
for ((attempt = 1; attempt <= 90; attempt++)); do
    for pid in "${pids[@]}"; do
        if ! kill -0 "$pid" 2>/dev/null; then
            echo "[sasco] A Node service exited during startup." >&2
            exit 1
        fi
    done
    if curl -fsS http://127.0.0.1:3001/api/health >/dev/null 2>&1 \
        && curl -fsS http://127.0.0.1:3000/ >/dev/null 2>&1; then
        ready=true
        break
    fi
    sleep 1
done
if [ "$ready" != true ]; then
    echo "[sasco] Frontend/backend did not become ready within 90 seconds." >&2
    exit 1
fi

nginx -g 'daemon off;' &
pids+=("$!")
echo "[sasco] Ready: nginx :80 -> frontend 127.0.0.1:3000; /api/ -> backend 127.0.0.1:3001"

set +e
wait -n "${pids[@]}"
status=$?
set -e
echo "[sasco] A service stopped (status=$status); stopping the container." >&2
if [ "$status" -eq 0 ]; then status=1; fi
exit "$status"
