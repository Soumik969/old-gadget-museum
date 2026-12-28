"""Helpers for building gadget parts from numbers.

Units: 1 = 1 cm.  X = right, Y = away from you, Z = up.  Fronts face -Y.
Every moving part is its own object, and its origin is the point it moves around.
"""
import math

import bpy
from mathutils import Matrix, Vector

ACROSS_FRONT = (math.radians(90), 0, 0)   # turns "up" towards the viewer (scope knobs)
ACROSS_RIGHT = (0, math.radians(90), 0)   # turns "up" towards the right (side sockets)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")


def material(name, color, rough=0.5, metal=0.0, alpha=1.0):
    """color is a hex string such as '#d9cfbb'."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    srgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Alpha"].default_value = alpha
    return mat


def _place(obj, name, at, mat, parent, turn):
    obj.name = obj.data.name = name
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    obj.rotation_euler = turn
    obj.location = at
    obj.parent = parent
    return obj


def _apply(obj):
    """Bake the object's modifiers into its mesh."""
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def soften(obj, bevel, segments=3):
    """Round the hard edges and shade smoothly. Call it after all cuts."""
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments = bevel, segments
        mod.limit_method, mod.angle_limit = "ANGLE", math.radians(40)
        mod.harden_normals = False
    for poly in obj.data.polygons:
        poly.use_smooth = True
    mod = obj.modifiers.new("normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    return _apply(obj)


def root(name, at=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.location, obj.parent = at, parent
    return obj


def box(name, size, at, mat, parent=None, bevel=0.1, pivot=(0, 0, 0), turn=(0, 0, 0)):
    """A box standing on `at`. `pivot` moves the origin, for example to a hinge edge."""
    w, d, h = size
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    for v in obj.data.vertices:
        v.co = Vector((v.co.x * w, v.co.y * d, (v.co.z + 0.5) * h)) - Vector(pivot)
    _place(obj, name, at, mat, parent, turn)
    return soften(obj, bevel) if bevel is not None else obj


def tube(name, radius, height, at, mat, parent=None, bevel=0.05, turn=(0, 0, 0), sides=40):
    """A cylinder standing on `at`; its own up axis is the axis it spins around."""
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=height, vertices=sides)
    obj = bpy.context.object
    for v in obj.data.vertices:
        v.co.z += height / 2
    _place(obj, name, at, mat, parent, turn)
    return soften(obj, bevel) if bevel is not None else obj


def prism(name, points, height, at, mat, parent=None, bevel=0.0, turn=(0, 0, 0)):
    """A flat outline (list of x, y points, anticlockwise) pulled up by `height`."""
    n = len(points)
    verts = [(x, y, 0) for x, y in points] + [(x, y, height) for x, y in points]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    _place(obj, name, at, mat, parent, turn)
    return soften(obj, bevel) if bevel is not None else obj


def rounded(w, h, r, steps=8):
    """Outline of a rounded rectangle, for prism()."""
    pts = []
    for cx, cy, start in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                          (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(steps + 1):
            a = math.radians(start + 90 * i / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def cut(obj, *cutters):
    """Remove the cutters from obj. Build both with bevel=None, then soften(obj, ...)."""
    bpy.context.view_layer.update()
    for cutter in cutters:
        mod = obj.modifiers.new("cut", "BOOLEAN")
        mod.operation, mod.solver, mod.object = "DIFFERENCE", "EXACT", cutter
        _apply(obj)
        bpy.data.objects.remove(cutter, do_unlink=True)
    return obj


def join(name, *objs):
    """Merge parts that never move separately. The first one's origin is kept."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


def picture_uv(obj, w, h, front=False):
    """Let the website lay a picture over the part's top, or over the front of a box that stands on its base."""
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    uv = obj.data.uv_layers.new(name="print")
    for loop in obj.data.loops:
        co = obj.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (co.x / w + 0.5, co.z / h if front else co.y / h + 0.5)


def export(path):
    """Write the file. Each part first gets a pivot of its own, because the compression step
    is allowed to move a mesh's origin, and then hinges and knobs would turn around the wrong point."""
    for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
        if "print" not in obj.data.uv_layers:          # only printed parts need picture coordinates
            while obj.data.uv_layers:
                obj.data.uv_layers.remove(obj.data.uv_layers[0])
        name = obj.name
        obj.name = name + "_mesh"
        pivot = root(name, parent=obj.parent)
        pivot.matrix_local = obj.matrix_local.copy()
        for child in list(obj.children):
            child.parent = pivot
        obj.parent = pivot
        obj.matrix_local = Matrix.Identity(4)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_apply=True,
                              export_yup=True, export_cameras=False, export_lights=False)


def preview(path, look_at=(0, 0, 4), distance=84, height=0.75, side=0.0, size=(960, 640), samples=16):
    """Render a picture so you can judge the shapes without opening the website."""
    scene = bpy.context.scene
    cam = bpy.data.objects.new("preview_cam", bpy.data.cameras.new("preview_cam"))
    cam.data.lens = 60
    direction = Vector((side, -1, height)).normalized()
    cam.location = Vector(look_at) + direction * distance
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    lamp = bpy.data.objects.new("preview_lamp", bpy.data.lights.new("preview_lamp", "AREA"))
    lamp.data.energy, lamp.data.size = 60000, 30
    lamp.location = (-35, -25, 60)
    lamp.rotation_euler = (Vector((35, 25, -58))).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.mesh.primitive_plane_add(size=400)
    floor = bpy.context.object
    floor.data.materials.append(material("preview_floor", "#6b5a48", 0.8))
    for o in (cam, lamp):
        scene.collection.objects.link(o)
    world = bpy.data.worlds.new("preview_world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.42, 0.55, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    scene.world, scene.camera = world, cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = samples, True
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in (cam, lamp, floor):
        bpy.data.objects.remove(o, do_unlink=True)
