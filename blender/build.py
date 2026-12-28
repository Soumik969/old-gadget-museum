"""npm run models: builds blender/out/bench.raw.glb. Add --preview for a picture as well."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
OUT.mkdir(exist_ok=True)
(HERE.parent / "src" / "models").mkdir(parents=True, exist_ok=True)   # the squeeze step writes here
sys.path.insert(0, str(HERE))

import bench   # noqa: E402
import bpy     # noqa: E402
import kit     # noqa: E402

kit.reset()
bench.build()
kit.export(OUT / "bench.raw.glb")

# Below here nothing affects the website: a file to open in Blender, and a group photo.
for name, at in {"player": (-9.5, -4, 0), "tape": (-9.5, -7.6, 3.3), "scope": (10, 6, 0), "note": (13, -9, 0)}.items():
    bpy.data.objects[name].location = at
plug = bpy.data.objects["plug"]
plug.location, plug.rotation_euler = (3.5, -11, 0.45), (1.5708, 0, 0.9)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "bench.blend"))
if "--preview" in sys.argv:
    kit.preview(OUT / "preview.png", look_at=(0, -1, 5))
print("parts:", ", ".join(sorted(o.name for o in bpy.data.objects)))
