#!/bin/sh
# G4 Home uninstaller — run ON the TV as root. Returns the TV to the stock LG Home.
#   sh uninstall.sh [--purge]     --purge also deletes /media/developer/g4data (settings, uploads, wallpapers)
# Never touches other apps (VI Translator, G4 VPN, Homebrew Channel ...) or system partitions.
set -u
PURGE=0; [ "${1:-}" = "--purge" ] && PURGE=1
say() { echo "[g4] $*"; }
# 1) stock LG Home back
rm -f /var/webos-profile/override/g4dev.json
luna-send -n 1 luna://com.webos.applicationManager/setDefaultApp '{"category":"home","appId":"com.webos.app.home"}' </dev/null >/dev/null 2>&1
luna-send -n 1 luna://com.webos.service.systemprofile/debug/rescan '{}' </dev/null >/dev/null 2>&1
say "stock LG Home restored"
# 2) undo RAM-only changes made by the service (privacy shield stubs, ad-block hosts)
for b in acr2 admanager nudge sportsalarm uploadd rdxd contentminer amazon-alexa-adapter trigger_alexa trigger_thinq lg.thinqai.adapter; do
  grep -q " /usr/sbin/$b " /proc/mounts && umount "/usr/sbin/$b" 2>/dev/null && say "unblocked $b"
done
grep -q 'G4 Home adblock' /etc/hosts 2>/dev/null && umount /etc/hosts 2>/dev/null && say "ad-block hosts removed"
luna-send -n 1 luna://com.webos.settingsservice/setSystemSettings '{"category":"option","settings":{"livePlus":"on"}}' </dev/null >/dev/null 2>&1
# 3) stop the backend and remove it
P=$(cat /tmp/g4svc.pid 2>/dev/null); [ -n "$P" ] && kill "$P" 2>/dev/null
for p in $(cat /tmp/g4svc.children 2>/dev/null); do kill "$p" 2>/dev/null; done
rm -rf /media/developer/apps/usr/palm/services/com.g4dev.service
rm -f /var/luna-service2-dev/services.d/com.g4dev.service.service /var/luna-service2-dev/services.d/com.g4dev.daemon.service \
      /var/luna-service2-dev/roles.d/com.g4dev.service.service.json /var/luna-service2-dev/roles.d/com.g4dev.home.json \
      /var/luna-service2-dev/api-permissions.d/com.g4dev.service.api*.json /var/luna-service2-dev/client-permissions.d/com.g4dev.home.json \
      /var/luna-service2-dev/manifests.d/com.g4dev.json
ls-control scan-services >/dev/null 2>&1
# 4) boot hooks
rm -f /var/lib/webosbrew/init.d/30-g4home /var/lib/webosbrew/init.d/40-g4devd /var/lib/webosbrew/init.d/45-g4dev-svc
say "service and boot hooks removed"
# 5) the app itself
luna-send -n 1 -w 60000 luna://com.webos.appInstallService/dev/remove '{"id":"com.g4dev.home"}' </dev/null >/dev/null 2>&1
say "G4 Home app removed"
[ "$PURGE" = 1 ] && rm -rf /media/developer/g4data && say "user data purged"
say "done (snapshots in /var/lib/webosbrew/g4dev are kept)"
