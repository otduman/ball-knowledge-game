# The painted scale

Two steps. Blender lights and renders each piece of a 3D scale; then a Python script
repaints every render as oil paint, bristle by bristle, and paints the grounds and buttons.

```bash
blender -b --factory-startup -P pieces.py     # renders to ref/ (not in git)
blender -b --factory-startup -P pieces.py -- only=f1+ufc   # just those sports
python paint.py                               # everything -> ../src/paint
python paint.py bg                            # or only: pieces, bg, buttons
python paint.py f1 ufc                        # or only those sports
```

Made with Blender 5.2 and Python 3.12 (numpy, opencv-python, Pillow).

`python icon.py`, after the renders, paints the icon for browser tabs and home screens into `../public`.

- `scale.py` is the 3D model and its lights; `pieces.py` loads it and renders the pieces.
- Each moving piece is painted three times. The page swaps between them so the picture
  is never quite still.
- The bowls are painted for the left side and mirrored by the page for the right. The grounds are not:
  each sport has a `_right` one of its own, or the two halves would look like one folded over.
- The grounds come in two shapes, `tall` and `wide`, with the dark parts where the words go.

A new sport needs a ball and colours in `pieces.py`, and colours in `paint.py`
(`GROUND`, `COL`, `SPORTS`). Tennis is ready but not in the game.
