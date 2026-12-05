#!/bin/sh
# G4: restore G4 Home + backend service + boot hooks to a frozen stable snapshot.
#   sh /var/lib/webosbrew/g4dev/restore-stable.sh            (latest: stable-v1.0)
#   sh /var/lib/webosbrew/g4dev/restore-stable.sh stable-v1.0
# User data (/media/developer/g4data: config, uploads, wallpapers) is kept as is.
NAME=${1:-stable-v1.0}
S=/var/lib/webosbrew/g4dev/$NAME
A=/media/developer/apps/usr/palm/applications/com.g4dev.home
V=/media/developer/apps/usr/palm/services/com.g4dev.service
[ -d "$S/app" ] && [ -d "$S/service" ] || { echo "snapshot $S not found"; exit 1; }
echo "restoring $NAME"
# app
rm -rf "$A.restore" && cp -a "$S/app" "$A.restore" && rm -rf "$A" && mv "$A.restore" "$A"
# service code (keep logs/state files in place)
rm -rf "$V/lib" "$V/web"
cp -a "$S/service/." "$V/"
chmod 755 "$V/run-direct.sh"
# boot hooks + LS2 registration source
for f in 30-g4home 40-g4devd 45-g4dev-svc; do [ -f "$S/init.d/$f" ] && cp "$S/init.d/$f" /var/lib/webosbrew/init.d/$f && chmod 755 /var/lib/webosbrew/init.d/$f; done
[ -d "$S/reg" ] && cp -a "$S/reg/." /var/lib/webosbrew/g4dev/reg/
# restart backend (pidfile + children, see lib/luna.js) and reload the home app
P=$(cat /tmp/g4svc.pid 2>/dev/null); [ -n "$P" ] && kill "$P" 2>/dev/null
sleep 1
for p in $(cat /tmp/g4svc.children 2>/dev/null); do kill "$p" 2>/dev/null; done
sh /var/lib/webosbrew/init.d/40-g4devd
sleep 3
# reload the home page so the new files run (close fails on webOS 24/26: closeByAppId; relaunch only if it was in front)
FG=$(luna-send -n 1 luna://com.webos.applicationManager/getForegroundAppInfo '{}' </dev/null 2>/dev/null)
luna-send -n 1 luna://com.webos.applicationManager/closeByAppId '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1 || \
  luna-send -n 1 luna://com.webos.applicationManager/close '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1
case "$FG" in *'"com.g4dev.home"'*) sleep 1; luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1;; esac
curl -s -m 8 http://127.0.0.1:8765/api/ping; echo
echo "restored $NAME"
