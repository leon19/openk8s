#!/usr/bin/env bash
set -eo pipefail

KUBECONFIG_DIR="${HOME}/.kube"
KUBECONFIG_FILE="${KUBECONFIG_DIR}/openk8s-test-int.yaml"
COMPOSE_FILE="${BASH_SOURCE[0]%/*}/../docker-compose.yml"
SLEEP_INTERVAL=3
MAX_RETRIES=40

cleanup() {
  echo "Cleaning up..."
  rm -f "${KUBECONFIG_FILE}"
  docker compose -f "${COMPOSE_FILE}" down -v 2>/dev/null || true
}
trap cleanup EXIT

check_prereqs() {
  local missing=0
  for cmd in docker kubectl bun; do
    if ! command -v "$cmd" &>/dev/null; then
      echo "Error: $cmd is required" >&2
      missing=1
    fi
  done
  if [ "$missing" -eq 1 ]; then
    exit 1
  fi
}

wait_for_kubeconfig() {
  local retries=0
  echo "Waiting for k3s to generate kubeconfig..."
  until docker compose -f "${COMPOSE_FILE}" exec k3s sh -c "test -f /etc/rancher/k3s/k3s.yaml" &>/dev/null; do
    retries=$((retries + 1))
    if [ "$retries" -ge "$MAX_RETRIES" ]; then
      echo "Error: kubeconfig was not generated" >&2
      docker compose -f "${COMPOSE_FILE}" logs k3s --tail=20 2>/dev/null || true
      exit 1
    fi
    sleep "${SLEEP_INTERVAL}"
  done
  echo "kubeconfig is available"
}

wait_for_api() {
  local retries=0
  echo "Waiting for k3s API server to be ready..."
  until kubectl --kubeconfig="${KUBECONFIG_FILE}" get nodes &>/dev/null; do
    retries=$((retries + 1))
    if [ "$retries" -ge "$MAX_RETRIES" ]; then
      echo "Error: k3s API server did not become ready" >&2
      exit 1
    fi
    sleep "${SLEEP_INTERVAL}"
  done
  echo "k3s API server is ready"
}

wait_for_pods() {
  echo "Waiting for demo workload pods to be running..."
  local retries=0
  until kubectl --kubeconfig="${KUBECONFIG_FILE}" get pods -n openk8s-demo -o json 2>/dev/null | python3 -c "
import json, sys
try:
    items = json.load(sys.stdin).get('items', [])
    running = [p for p in items if p.get('status', {}).get('phase') == 'Running']
    if len(running) >= 3:
        sys.exit(0)
except: pass
sys.exit(1)
" &>/dev/null; do
    retries=$((retries + 1))
    if [ "$retries" -ge "$MAX_RETRIES" ]; then
      echo "Warning: demo pods not all running, continuing anyway" >&2
      break
    fi
    sleep "${SLEEP_INTERVAL}"
  done
  echo "Demo workload pods are ready"
}

check_prereqs

echo "Starting k3s cluster..."
docker compose -f "${COMPOSE_FILE}" up -d k3s

wait_for_kubeconfig

echo "Extracting kubeconfig..."
mkdir -p "${KUBECONFIG_DIR}"
docker compose -f "${COMPOSE_FILE}" exec k3s cat /etc/rancher/k3s/k3s.yaml \
  | sed 's/127\.0\.0\.1/localhost/g' \
  > "${KUBECONFIG_FILE}"
chmod 600 "${KUBECONFIG_FILE}"

export KUBECONFIG="${KUBECONFIG_FILE}"

wait_for_api
wait_for_pods

echo "Running integration tests..."
exec bun test src/lib/kubectl/integration/
