# Bundled avatars

`character.glb` is jojo-desktop-mate's built-in **Girl**; `character-boy.glb` is the
built-in **Boy**. Choose **Settings → Avatar → Choose avatar**.

To use your own character instead:

1. Download a humanoid GLB (Ready Player Me, Mixamo "FBX → glTF", or any rigged
   character with a Mixamo-style skeleton).
2. Use **Settings → Avatar → Choose .glb**, or rename it **`character.glb`**.

The model is scaled to 1.78 m, centred and grounded automatically. Animation
clips are matched by name — see the main README for the expected names.

`winter-sleigh.glb`, `winter-santa.glb` and `winter-reindeer.glb` bring the
reminders from 15 December to 1 January. `scripts/blender/build_winter.sh` rebuilds
them. The reindeer is based on
[Old Deer Male](https://opengameart.org/content/old-deer-male) by Čestmír Dammer (CC0).

No file here? jojo-desktop-mate quietly falls back to its built-in procedural human,
which needs no downloads at all.

The walk of Remy, Girl, Vanguard Boy and Woman is the Cyber Bot walk, fitted to each skeleton with
`node scripts/retarget-walk.mjs` (see the top of that file).

Woman is built from the full Woman_01 model by `scripts/woman/mesh.py` and `scripts/woman/rig.py`, and moves
with Remy's clips (`scripts/retarget-clips.mjs`). She has expressions: blink, smile, open and brows.

Every model is compressed as its last step, which roughly halves it without touching the
textures. Do this after rebuilding one; the scripts read uncompressed files:

```sh
npx @gltf-transform/cli@4 meshopt in.glb out.glb --level high
```

Keep textures at 2048 px for a body and 1024 px for clothes and hair. A 4096 px picture takes 90 MB of
graphics memory and looks the same: the avatar is at most about 1000 pixels tall.
