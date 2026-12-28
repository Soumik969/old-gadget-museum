# Old gadget museum

If BUILD-GUIDE.md is present, read it first. Work on one step at a time and stop at that step's check.

- `npm run models` rebuilds the 3D parts, `npm run dev` runs the site, `npm run build` checks types and builds it.
- After a visual change, look at the result: `blender/out/preview.png`, then the page at 1280x720 and 390x844.
- The site finds parts by name (`key_play`, `knob_time`, `player_door`). Renaming one in `blender/` means renaming it in `src/`.
- A part's origin is the point it moves around, and its own up axis is the axis it turns on or is pressed along.
- Keep `--flatten false --join false --prune-attributes false` in the squeeze command. Without them parts merge or labels go blank.
- Printed names go above or beside a knob, never below it: seen from above, the knob hides them.
- First load stays under 1 MB. Music loads only once it is needed.
- Every control works by mouse, touch and keyboard, and does something. No dead buttons.
- Invented names and logos only. No real brands, no copied products, no game ROMs, no music without a licence.
- `/bench/` is a permanent address. Never move it.
