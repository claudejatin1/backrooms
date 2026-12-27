# UNLET: Beyond Reality

A first-person psychological horror survival game for the browser. A building keeps adding empty floors for tenants who never came, and you are inside it.

Built with Three.js, Web Audio and plain ES modules. There are no asset files: every texture, model, creature and sound is generated in code.

## Play

Live: https://claudejatin1.github.io/backrooms/

To keep a copy, download `unlet.html`. It is the whole game in one file and opens in a browser without a server or a connection.

To work on the source, serve the folder with any static server (`npx serve .`), because ES modules do not load from `file://`. After changing it, run `npm i esbuild && node tools/build.mjs` to rebuild `unlet.html`.

## Install it

On the [live page](https://claudejatin1.github.io/backrooms/), choose **Install app** or **Add to Home screen** in the browser menu. On an iPhone use Share, then *Add to Home Screen*. The game gets its own icon, opens full screen and works offline.

`manifest.webmanifest`, `icons/` and `sw.js` make this work. `sw.js` fetches new files whenever there is a connection, so it needs no change when the game is updated.

## Controls

| | Desktop | Touch |
|---|---|---|
| Move, look | WASD, mouse | Left thumb, right thumb |
| Run | Shift | Push the stick past its edge, or the run button |
| Crouch, jump | Ctrl or C, Space | Buttons |
| Interact | E or left click (hold when a bar shows) | Hand button |
| Flashlight, beam, battery | F, Q, R | Torch button (hold to change beam) |
| Items | 1 to 5, wheel, G | Item button (hold to switch) |
| Inventory, notes, pause | I, J, Esc | Bag, pause |
