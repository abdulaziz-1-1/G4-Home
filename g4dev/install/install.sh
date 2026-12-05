#!/bin/sh
# G4 Home installer / updater — run ON a rooted LG webOS TV as root, from the extracted release bundle.
#   sh install.sh [--set-home] [--check] [--force]
#     --check     only run the compatibility check
#     --set-home  make G4 Home the system Home app (reversible: uninstall.sh or Settings > Advanced)
#     --force     install even if the compatibility check reports warnings (never bypasses hard failures)
# Idempotent: running it again upgrades in place and keeps user data (/media/developer/g4data).
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
APP_ID=com.g4dev.home
APP_DIR=/media/developer/apps/usr/palm/applications/$APP_ID
SVC_DIR=/media/developer/apps/usr/palm/services/com.g4dev.service
G4=/var/lib/webosbrew/g4dev
VER=$(cat "$HERE/VERSION" 2>/dev/null || echo unknown)
SET_HOME=0; CHECK=0; FORCE=0
for a in "$@"; do case "$a" in --set-home) SET_HOME=1;; --check) CHECK=1;; --force) FORCE=1;; esac; done
say() { echo "[g4] $*"; }
fail() { echo "[g4] ERROR: $*"; exit 1; }
warn=0

# ---------------------------------------------------------------- compatibility
say "G4 Home $VER installer"
[ "$(id -u)" = 0 ] || fail "must run as root (rooted TV with Homebrew Channel)"
[ -d /media/developer ] || fail "/media/developer missing (developer area not present)"
[ -x /usr/bin/luna-send ] || fail "luna-send not found: not a webOS TV?"
[ -x /usr/bin/node ] || fail "node not found (/usr/bin/node): webOS 4+ required"
NODE_MAJOR=$(/usr/bin/node -v | sed 's/^v\([0-9]*\).*/\1/')
[ "$NODE_MAJOR" -ge 12 ] 2>/dev/null || fail "Node $NODE_MAJOR too old (need >= 12)"
[ -d /var/lib/webosbrew/init.d ] || { say "WARN: Homebrew Channel init.d not found — boot persistence will not work"; warn=1; }
INFO=$(luna-send -n 1 luna://com.webos.service.tv.systemproperty/getSystemInfo '{"keys":["modelName","sdkVersion","firmwareVersion"]}' </dev/null 2>/dev/null)
MODEL=$(echo "$INFO" | sed -n 's/.*"modelName": *"\([^"]*\)".*/\1/p')
SDK=$(echo "$INFO" | sed -n 's/.*"sdkVersion": *"\([^"]*\)".*/\1/p')
SDK_MAJOR=$(echo "$SDK" | cut -d. -f1)
WAM=$(for f in /usr/bin/WebAppMgr /usr/lib/libcbe.so* /usr/lib/libchromium*; do strings "$f" 2>/dev/null | grep -m1 -o 'Chrome/[0-9]\{2,3\}\.' ; done | head -1 | sed 's/[^0-9]//g')
say "model=$MODEL sdk=$SDK node=v$NODE_MAJOR wam=Chromium ${WAM:-?} arch=$(uname -m)"
if [ -n "$SDK_MAJOR" ] && [ "$SDK_MAJOR" -lt 7 ] 2>/dev/null; then say "WARN: webOS SDK $SDK < 7 (webOS 22): UI needs Chromium 111+ CSS"; warn=1; fi
if [ -n "$WAM" ] && [ "$WAM" -lt 111 ] 2>/dev/null; then say "WARN: WebAppMgr Chromium $WAM < 111: some visual effects will degrade"; warn=1; fi
case "$MODEL" in OLED77G46LA|OLED77G46LA.*) ;; *) say "WARN: model is not the tested OLED77G46LA"; warn=1;; esac
case "$SDK" in 11.2|11.2.*) ;; *) say "WARN: SDK is not the tested 11.2.x"; warn=1;; esac
FW=$(echo "$INFO" | sed -n 's/.*"firmwareVersion": *"\([^"]*\)".*/\1/p')
case "$FW" in 43.21.96|43.21.96.*) ;; *) say "WARN: firmware is not the tested 43.21.96 (reported: ${FW:-unknown})"; warn=1;; esac
FREE=$(df -k /media/developer | awk 'NR==2{print int($4/1024)}')
[ "${FREE:-0}" -ge 100 ] || fail "need 100 MB free in /media/developer (have ${FREE}MB)"
[ "$CHECK" = 1 ] && { say "compatibility check done (warnings: $warn)"; [ "$warn" = 0 ] && exit 0; exit 2; }
[ "$warn" = 1 ] && [ "$FORCE" = 0 ] && fail "warnings above — re-run with --force to install anyway"

# ---------------------------------------------------------------- backup current install
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$G4"
if [ -d "$APP_DIR" ] || [ -d "$SVC_DIR" ]; then
  B="$G4/backup-before-$VER-$STAMP"; mkdir -p "$B"
  [ -d "$APP_DIR" ] && cp -a "$APP_DIR" "$B/app"
  [ -d "$SVC_DIR" ] && cp -a "$SVC_DIR" "$B/service"
  cp -a /var/lib/webosbrew/init.d "$B/init.d" 2>/dev/null
  say "backup of the previous install: $B"
fi

# ---------------------------------------------------------------- app (IPK first time, in-place update afterwards)
if [ -d "$APP_DIR" ]; then
  cp -a "$HERE/app/." "$APP_DIR/" && chown -R 1001:1001 "$APP_DIR" 2>/dev/null
  say "G4 Home app updated in place"
else
  IPK=$(ls "$HERE"/com.g4dev.home_*_all.ipk 2>/dev/null | head -1)
  [ -n "$IPK" ] || fail "app IPK missing from bundle"
  cp "$IPK" /tmp/g4home-install.ipk
  luna-send -w 120000 -i luna://com.webos.appInstallService/dev/install '{"id":"com.ares.defaultName","ipkUrl":"/tmp/g4home-install.ipk","subscribe":true}' </dev/null 2>&1 | grep -m1 -E '"state": *"installed"|fail|error' >/tmp/g4home-install.log &
  P=$!; i=0; while kill -0 $P 2>/dev/null && [ $i -lt 120 ]; do sleep 1; i=$((i+1)); done; kill $P 2>/dev/null
  [ -d "$APP_DIR" ] || fail "IPK install failed: $(cat /tmp/g4home-install.log)"
  say "G4 Home app installed"
fi

# ---------------------------------------------------------------- backend service (root) + LS2 registration
mkdir -p "$SVC_DIR"
rm -rf "$SVC_DIR/lib" "$SVC_DIR/web"
cp -a "$HERE/service/." "$SVC_DIR/"
chmod 755 "$SVC_DIR/run-direct.sh"
mkdir -p "$G4/reg"; cp -a "$HERE/register/." "$G4/reg/"
for sub in services.d roles.d api-permissions.d client-permissions.d manifests.d; do
  [ -d "$G4/reg/$sub" ] || continue; mkdir -p "/var/luna-service2-dev/$sub"; cp "$G4/reg/$sub/"* "/var/luna-service2-dev/$sub/" 2>/dev/null
done
ls-control scan-services >/dev/null 2>&1
say "service + LS2 registration installed"

# ---------------------------------------------------------------- boot hooks + restore tooling
if [ -d /var/lib/webosbrew/init.d ]; then
  for f in "$HERE"/init.d/*; do cp "$f" /var/lib/webosbrew/init.d/; chmod 755 "/var/lib/webosbrew/init.d/$(basename "$f")"; done
  say "boot hooks installed"
fi
cp "$HERE/restore-stable.sh" "$HERE/uninstall.sh" "$G4/" 2>/dev/null

# ---------------------------------------------------------------- restart backend (stop old instance + its luna-send children)
P=$(cat /tmp/g4svc.pid 2>/dev/null); [ -n "$P" ] && kill "$P" 2>/dev/null
for d in /proc/[0-9]*; do c=$( (tr '\000' ' ' < $d/cmdline) 2>/dev/null); case "$c" in "com.g4dev.service "*|*com.g4dev.service/service.js*) kill ${d#/proc/} 2>/dev/null;; esac; done
sleep 1; for p in $(cat /tmp/g4svc.children 2>/dev/null); do kill "$p" 2>/dev/null; done
luna-send -n 1 -w 10000 luna://com.g4dev.service/ping '{}' </dev/null >/dev/null 2>&1
sleep 2
curl -s -m 8 http://127.0.0.1:8765/api/ping | grep -q '"returnValue":true' && say "service running ($(curl -s -m 5 http://127.0.0.1:8765/api/ping))" || say "WARN: service did not answer yet (it starts on first use)"
# reload the home page so the new files run (close fails on webOS 24/26: closeByAppId; relaunch only if it was in front)
FG=$(luna-send -n 1 luna://com.webos.applicationManager/getForegroundAppInfo '{}' </dev/null 2>/dev/null)
luna-send -n 1 luna://com.webos.applicationManager/closeByAppId '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1 || \
  luna-send -n 1 luna://com.webos.applicationManager/close '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1
case "$FG" in *'"com.g4dev.home"'*) sleep 1; luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1;; esac

# ---------------------------------------------------------------- optional: G4 Home as the system Home
if [ "$SET_HOME" = 1 ]; then
  mkdir -p /var/webos-profile/override
  printf '%s\n' '{"defaultApps":{"support":true,"categories":{"home":"com.g4dev.home"}}}' > /var/webos-profile/override/g4dev.json
  luna-send -n 1 luna://com.webos.applicationManager/setDefaultApp '{"category":"home","appId":"com.g4dev.home"}' </dev/null >/dev/null 2>&1
  luna-send -n 1 luna://com.webos.service.systemprofile/debug/rescan '{}' </dev/null >/dev/null 2>&1
  say "G4 Home is now the Home app (press Home)"
fi
say "done. Restore previous: sh $G4/restore-stable.sh <snapshot> | remove: sh $G4/uninstall.sh"
