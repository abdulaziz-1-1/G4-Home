#!/bin/sh
# G4 service runner: plain node (no run-js-service jail/idle-kill), root, proper addon paths
NODE_PATH=/usr/lib/nodejs:/usr/lib/node_modules exec /usr/bin/node /media/developer/apps/usr/palm/services/com.g4dev.service/service.js --disable-timeouts
