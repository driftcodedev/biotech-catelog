#!/bin/bash
# The collector's door: its one-time setup on the droplet (2026-12-19; Brett: "I'm okay with recommendation 1").
#
# What it sets up (see door.py for why):
#   1. pokemon-door.service - door.py, a small mailbox for what the website, the phone app and the nightly run tabs send,
#      as user collector on 127.0.0.1:8787 (python3 with no packages; its files in /opt/pokemon-collector/data/door)
#   2. Caddy - the web server in front of it: it gets and renews the https certificates by itself and hands every request
#      on to the door. Two names for this machine's one address (two free address services, either may be down):
#         https://165-22-191-104.sslip.io     https://165.22.191.104.nip.io
#   3. ports 80 and 443 opened in this machine's own firewall (ufw), if it is on
#
# Run as root, in the DigitalOcean web console:   bash /opt/pokemon-collector/repo/door_setup.sh
# Safe to run again (it rewrites its two files and restarts the two services). To undo:
#   systemctl disable --now pokemon-door caddy; rm /etc/systemd/system/pokemon-door.service; apt-get remove -y caddy
set -uo pipefail
BASE=/opt/pokemon-collector
IP=165.22.191.104
NAMES="165-22-191-104.sslip.io 165.22.191.104.nip.io"
LOG=/root/door_setup.log
exec > >(tee -a "$LOG") 2>&1
echo "== door setup, $(date -u +%FT%TZ)"
fail() { echo "STOPPED: $*"; echo "==== RESULT: NOT DONE (see above; the whole output is in $LOG) ===="; exit 1; }
[ "$(id -u)" = 0 ] || fail "run this as root"
[ -f $BASE/repo/door.py ] || fail "door.py is not in $BASE/repo yet - wait for the collector's next pull (5 minutes) or: sudo -u collector git -C $BASE/repo pull --ff-only"

# this machine must be the one the pages were given
mine=$(curl -s --max-time 5 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address || true)
[ -n "$mine" ] || mine=$(hostname -I | tr ' ' '\n' | grep -v -E '^(10\.|127\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)' | head -1)
[ "$mine" = "$IP" ] || fail "this machine's public address is '$mine'; the pages expect $IP"

# 1. the door
install -d -o collector -g collector $BASE/data/door
cat > /etc/systemd/system/pokemon-door.service <<EOF
[Unit]
Description=Pokemon collector's door (messages from the website, the phone app and the run tabs)
After=network-online.target
Wants=network-online.target

[Service]
User=collector
Group=collector
Environment=DOOR_HOME=$BASE/data/door
Environment=PYTHONUNBUFFERED=1
ExecStart=/usr/bin/python3 $BASE/repo/door.py
Restart=always
RestartSec=3
MemoryMax=300M
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable pokemon-door >/dev/null 2>&1
systemctl restart pokemon-door
ok=""
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  if curl -s --max-time 3 http://127.0.0.1:8787/v1/health | grep -q healthy; then ok=1; break; fi
done
if [ -z "$ok" ]; then journalctl -u pokemon-door -n 15 --no-pager; fail "the door does not answer on 127.0.0.1:8787"; fi
echo "door: answering on 127.0.0.1:8787"

# 2. Caddy
if ! command -v caddy >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || true
  apt-get install -y -qq caddy || fail "apt could not install caddy"
fi
cat > /etc/caddy/Caddyfile <<EOF
# The collector's door (door_setup.sh in the repo): https for the pages, handed on to door.py on this machine.
165-22-191-104.sslip.io, 165.22.191.104.nip.io {
	request_body {
		max_size 8MB
	}
	reverse_proxy 127.0.0.1:8787
}
EOF
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; fail "Caddy does not accept its settings file"; }
systemctl enable caddy >/dev/null 2>&1
systemctl restart caddy || { journalctl -u caddy -n 15 --no-pager; fail "Caddy did not start"; }

# 3. this machine's own firewall
fw="off"
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fw="on, 80 and 443 opened"
fi

# 4. the certificates take a few seconds to a minute the first time
echo "waiting for the certificates..."
declare -A code
for try in $(seq 1 18); do
  all=1
  for n in $NAMES; do
    code[$n]=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 https://$n/v1/health 2>/dev/null || true)
    [ "${code[$n]}" = "200" ] || all=""
  done
  [ -n "$all" ] && break
  sleep 5
done

echo
echo "==== RESULT ===="
echo "door.py:   $(systemctl is-active pokemon-door)"
echo "caddy:     $(systemctl is-active caddy), $(caddy version 2>/dev/null | head -1 | cut -c1-24)"
for n in $NAMES; do echo "https://$n -> ${code[$n]:-none}"; done
echo "firewall:  $fw"
echo "memory:    $(free -m | awk '/^Mem:/ {print $7}') MB available, door $(ps -o rss= -C python3 | sort -n | head -1 | awk '{printf "%d", $1/1024}') MB, caddy $(ps -o rss= -C caddy | awk '{s+=$1} END {printf "%d", s/1024}') MB"
echo "listening: $(ss -ltn 2>/dev/null | awk 'NR>1 {print $4}' | grep -E ':(80|443|8787)$' | tr '\n' ' ')"
bad=""
for n in $NAMES; do [ "${code[$n]:-}" = "200" ] || bad=1; done
if [ -n "$bad" ]; then
  echo "A name did not answer 200 yet. If both say 000: ports 80 / 443 may be closed in DigitalOcean's own firewall"
  echo "(Networking > Firewalls), or the certificate is still being issued: journalctl -u caddy -n 30 --no-pager"
  echo "==== RESULT: PARTLY DONE ===="
else
  echo "==== RESULT: DONE ===="
fi
