#!/usr/bin/env bash
# 모의 테스트가 쓰는 Piston 런타임을 설치한다. 이미 있으면 건너뛴다.
# 런타임은 named volume(piston-packages)에 남으므로 보통 한 번만 실행하면 된다.
#
#   npm run piston:setup
#
# C 는 별도 패키지가 아니라 gcc 패키지가 language "c" 로 노출한다.
# Verilog 는 iverilog 패키지이고 language "iverilog" (별칭 verilog) 로 노출된다.
set -euo pipefail

PISTON_URL="${PISTON_URL:-http://localhost:2000}"
PACKAGES="python:3.12.0 gcc:10.2.0 iverilog:11.0.0"

echo "실행 서버를 기다립니다 ($PISTON_URL)"
for _ in $(seq 1 30); do
  if curl -sf --max-time 3 "$PISTON_URL/api/v2/runtimes" >/dev/null; then
    break
  fi
  sleep 2
done

if ! curl -sf --max-time 3 "$PISTON_URL/api/v2/runtimes" >/dev/null; then
  echo "실행 서버에 연결하지 못했습니다. 먼저 npm run piston:up 을 실행하세요." >&2
  exit 1
fi

installed=$(curl -s "$PISTON_URL/api/v2/runtimes")

for package in $PACKAGES; do
  language="${package%%:*}"
  version="${package##*:}"

  # runtimes 는 설치된 것만 준다. gcc 는 language 가 "c" 로 나오므로 runtime 값도 함께 본다.
  if printf '%s' "$installed" | grep -q "\"$language\""; then
    echo "건너뜀: $language $version (이미 설치됨)"
    continue
  fi

  echo "설치: $language $version"
  curl -s -X POST "$PISTON_URL/api/v2/packages" \
    -H 'Content-Type: application/json' \
    -d "{\"language\":\"$language\",\"version\":\"$version\"}"
  echo
done

echo
echo "설치된 런타임:"
curl -s "$PISTON_URL/api/v2/runtimes"
echo
