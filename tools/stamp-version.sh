#!/bin/sh
# Updates the ?v= stamps in index.html so visitors' browsers load the new files after an update.
# Run from the project folder before committing:  sh tools/stamp-version.sh
cd "$(dirname "$0")/.." || exit 1
v=$(date +%Y%m%d%H%M%S)
sed -i.bak -E "s/\?v=[0-9]+/?v=$v/g" index.html && rm -f index.html.bak
echo "index.html stamped with v=$v"
