#!/usr/bin/env bash
set -euo pipefail

GATEWAY_URL="${GATEWAY_URL:-http://localhost:3000}"

echo "=== Health Check ==="
for port in 3000 3001 3002 3003 3004; do
  echo -n "Port $port: "
  curl -sf "http://localhost:$port/health" | head -c 120
  echo ""
done

echo ""
echo "=== Happy Path: Create Order ==="
RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "$GATEWAY_URL/api/orders" \
  -H "Content-Type: application/json" \
  -d '{"userId":"U001","productId":"P001","quantity":2}')
echo "$RESPONSE"
echo ""

echo "=== Error Path: Out of Stock ==="
curl -s -X POST "$GATEWAY_URL/api/orders" \
  -H "Content-Type: application/json" \
  -d '{"userId":"U002","productId":"OUT_OF_STOCK","quantity":1}' | jq . 2>/dev/null || true
echo ""

echo "=== Error Path: Payment Failed ==="
curl -s -X POST "$GATEWAY_URL/api/orders" \
  -H "Content-Type: application/json" \
  -d '{"userId":"U003","productId":"PAYMENT_FAIL","quantity":1}' | jq . 2>/dev/null || true
echo ""

echo "=== Done ==="
echo "Grafana (Tempo): http://localhost:3300  → Explore → Tempo → Search"
echo "Kibana (logs):   http://localhost:5601"
echo "Tip: Cari trace di Grafana dengan service 'api-gateway'"
