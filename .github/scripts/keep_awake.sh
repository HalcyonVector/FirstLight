#!/usr/bin/env bash
# Pings a Render free service so it never idles long enough to sleep, and opens a
# GitHub issue (which GitHub emails to the owner) when the service stays down.
#
# Why this exists: on 2027-01-01 Render failed to wake the sleeping service
# ("hibernate-wake-error"), every cron-job.org ping got a 503, and the cron job
# went inactive after 26 failures in a row. Nobody was told. This pinger does
# not give up, and it reports.
#
# Required: HEALTH_URL. Opening issues also needs GH_TOKEN and GH_REPO.
set -uo pipefail

: "${HEALTH_URL:?set HEALTH_URL to the health endpoint}"
RUN_SECONDS="${RUN_SECONDS:-19800}"     # 5.5 hours, inside GitHub's 6-hour job limit
PING_EVERY="${PING_EVERY:-240}"         # Render sleeps after 15 idle minutes
PING_TIMEOUT="${PING_TIMEOUT:-120}"     # a cold start can take about a minute
ALERT_AFTER="${ALERT_AFTER:-5}"         # failures in a row, about 20 minutes
ISSUE_TITLE="${ISSUE_TITLE:-The API is not answering}"

open_issue_number() {
  gh issue list --state open --limit 100 --json number,title \
    --jq "map(select(.title == \"$ISSUE_TITLE\"))[0].number // empty"
}

report_down() {
  local code="$1" routing="$2" number
  number="$(open_issue_number)" || return 1
  [ -n "$number" ] && return 0
  gh issue create --title "$ISSUE_TITLE" --body "$(
    printf '%s failed %s checks in a row.\n\n' "$HEALTH_URL" "$ALERT_AFTER"
    printf -- '- Last answer: HTTP %s\n- Render routing: %s\n\n' "$code" "${routing:-none}"
    printf 'Check the service in Render, then check that its cron-job.org job is still active.\n'
    printf 'This issue closes itself when the API answers again.\n'
  )"
}

report_up() {
  local number
  number="$(open_issue_number)" || return 1
  [ -z "$number" ] && return 0
  gh issue close "$number" --comment "The API is answering again."
}

headers="$(mktemp)"
trap 'rm -f "$headers"' EXIT
failures=0
# An issue may be left open by an earlier run, so the first success always checks.
needs_close=true
needs_open=true
end=$((SECONDS + RUN_SECONDS))

while :; do
  : > "$headers"
  code="$(curl -sS --max-time "$PING_TIMEOUT" -D "$headers" -o /dev/null -w '%{http_code}' "$HEALTH_URL")"
  routing="$(tr -d '\r' < "$headers" | sed -n 's/^x-render-routing: *//Ip' | tail -n 1)"
  echo "$(date -u +%H:%M:%S) HTTP $code ${routing}"

  if [ "$code" = "200" ]; then
    failures=0
    needs_open=true
    if $needs_close && report_up; then
      needs_close=false
    fi
  else
    failures=$((failures + 1))
    if [ "$failures" -ge "$ALERT_AFTER" ] && $needs_open && report_down "$code" "$routing"; then
      needs_open=false
      needs_close=true
    fi
  fi

  [ $((SECONDS + PING_EVERY)) -ge "$end" ] && break
  sleep "$PING_EVERY"
done
