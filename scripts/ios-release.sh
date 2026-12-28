#!/bin/bash
# Builds the iPhone and iPad app from this folder and opens it in Xcode's
# Organizer, ready to send to App Store Connect. Runs on a Mac with Xcode.
# Sending it to Apple is a button you press there; this script uploads nothing.
set -euo pipefail
cd "$(dirname "$0")/.."

stop() { echo; echo "Stopped: $1"; exit 1; }

[ "$(uname)" = Darwin ] || stop "this step needs a Mac."
command -v xcodebuild >/dev/null || stop "install Xcode from the App Store and open it once."
command -v xcodegen >/dev/null || stop "XcodeGen is missing. Install it with: brew install xcodegen"
[ -d node_modules/vite ] || stop "the build tools are missing. Run: npm ci"

# The team that signs the app is written inside the certificates already on this Mac.
teams() {
  local name
  for name in "Apple Development" "Apple Distribution" "iPhone Distribution"; do
    security find-certificate -a -c "$name" -p 2>/dev/null || true
  done | awk '
    /BEGIN CERTIFICATE/ { pem = ""; on = 1 }
    on { pem = pem $0 "\n" }
    /END CERTIFICATE/ { on = 0; cmd = "openssl x509 -noout -subject 2>/dev/null"; printf "%s", pem | cmd; close(cmd) }
  ' | sed -nE 's/.*OU ?= ?([A-Z0-9]{10}).*/\1/p' | sort -u
}
TEAM="${TEAM:-}"
if [ -z "$TEAM" ]; then
  found="$(teams)"
  count="$(printf '%s' "$found" | grep -c . || true)"
  [ "$count" -ge 1 ] || stop "no signing team found. In Xcode, open Settings > Accounts and add your Apple ID, then run: TEAM=YOURTEAMID npm run ios:release"
  [ "$count" -eq 1 ] || stop "more than one team is on this Mac: $(echo $found). Pick one with: TEAM=THEID npm run ios:release"
  TEAM="$found"
fi

version="$(sed -nE 's/.*MARKETING_VERSION: "(.*)".*/\1/p' ios/project.yml)"
build="$(sed -nE 's/.*CURRENT_PROJECT_VERSION: "(.*)".*/\1/p' ios/project.yml)"
echo "Building Paper Plane Run $version ($build) for team $TEAM"

npm run ios:generate
archive="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)/Paper Plane Run $version ($build).xcarchive"
xcodebuild \
  -project ios/PaperPlaneRun.xcodeproj \
  -scheme PaperPlaneRun \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$archive" \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM" \
  -quiet \
  archive

echo
echo "Built $version ($build). Xcode is opening it now."
echo "Press Distribute App, choose App Store Connect, then Upload."
open "$archive"
