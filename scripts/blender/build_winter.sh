#!/bin/sh
# Rebuild the sleigh, Santa and reindeer models used during the holidays.
#   sh scripts/blender/build_winter.sh <blender> <deer1.blend> <work folder>
# deer1.blend is "Old Deer Male" (CC0): https://opengameart.org/content/old-deer-male
set -e
blender=$1 deer=$2 work=$3
here=$(dirname "$0")
models="$here/../../src/renderer/public/models"
"$blender" -b -P "$here/build_sleigh.py" -- "$work/sleigh.glb" &
"$blender" -b -P "$here/build_santa.py" -- "$models/character-remy.glb" "$work/santa.glb" &
"$blender" -b --disable-autoexec "$deer" -P "$here/build_reindeer.py" -- "$work/reindeer.glb" &
wait
for name in sleigh santa reindeer; do
  npx --yes @gltf-transform/cli@4 meshopt "$work/$name.glb" "$models/winter-$name.glb" --level high
done
