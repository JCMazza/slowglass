# Hollis world: browser preview

A dev-only page that mounts the scene kit (`../kit.ts`) with the vendored three.js 0.187, so the character and
the glasshouse can be looked at and tuned without a phone. Nothing here ships.

Build the kit into a browser module (three stays external and comes from the import map), copy the page next
to it, and serve the art folder:

```sh
ESBUILD=node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild
$ESBUILD apps/mobile/src/shared/world/kit.ts --bundle --format=esm --external:three \
  --outfile=C:/tmp/slowglass-art/world-preview/kit.js
cp apps/mobile/src/shared/world/preview/index.html C:/tmp/slowglass-art/world-preview/
cd C:/tmp/slowglass-art && python -m http.server 8899 --bind 127.0.0.1
```

Open `http://127.0.0.1:8899/world-preview/index.html`. URL params: `pose`, `time`, `framing=diorama`,
`letter=1`, `reduce=1`, `shadows=0`, `wide=1`. The panel shows draw calls (including the shadow pass),
triangles and programs for the current frame.
