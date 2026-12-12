#!/bin/sh
# Rebuild the browser-only game logic with the Dart 3.14 SDK. Flutter is not needed.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
dart compile js -O2 --csp --no-source-maps -o "$tmp/geo-model.js" sources/geoquest/web_data_main.dart
cp "$tmp/geo-model.js" dist/assets/geoquest/
