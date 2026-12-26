# UNLET: Beyond Reality

A first-person psychological horror survival game for the browser. A building keeps adding empty floors for tenants who never came, and you are inside it.

Built with Three.js, Web Audio and plain ES modules. There are no asset files: every texture, model, creature and sound is generated in code.

## Play

Serve the folder with any static server and open it:

```
npx serve .
```

ES modules do not load from `file://`, so opening `index.html` by double-click will not work.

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
