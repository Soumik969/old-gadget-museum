"""Builds the whole bench: cassette player, tape, oscilloscope and plug.

Run through build.py. Names matter: the website finds moving parts by name.
"""
import math

from kit import (ACROSS_FRONT, ACROSS_RIGHT, box, cut, join, material, picture_uv, prism, root,
                 rounded, soften, tube)

PITCH = 2.125  # half the distance between a cassette's two hubs


def palette():
    return dict(
        putty=material("putty", "#cfc4ae", 0.55),
        black=material("black", "#1b1a1c", 0.5),
        alloy=material("alloy", "#b9b7b0", 0.35, 0.9),
        ivory=material("ivory", "#ece3cd", 0.45),
        orange=material("orange", "#d9541e", 0.45),
        enamel=material("enamel", "#4d6470", 0.5),
        smoke=material("smoke", "#2a2622", 0.12, alpha=0.16),
        tape_shell=material("tape_shell", "#2b2a2e", 0.42),
        tape_brown=material("tape_brown", "#3a2216", 0.3),
        white=material("white", "#efece4", 0.4),
        led=material("led", "#5a1109", 0.35),
        screen=material("screen", "#07130d", 0.25),
        label=material("label", "#f1e6cc", 0.75),
        panel=material("panel", "#c9ccc6", 0.6),
    )


def build_tape(m):
    """The worked example of a finished part: real cassette sizes, 10.0 x 6.4 x 1.2 cm."""
    t = root("tape")
    hub_y = 0.3

    # Shell: two halves with a hairline seam between them, like the real thing.
    halves = []
    for i, z in enumerate((0.16, 0.605)):
        half = prism(f"half{i}", rounded(10.04, 6.38, 0.3), 0.435, (0, 0, z), m["tape_shell"], t,
                     bevel=None)
        cutters = [tube("c", 0.56, 3, (s * PITCH, hub_y, -1), m["tape_shell"], t, bevel=None)
                   for s in (-1, 1)]
        cutters.append(prism("c", rounded(2.1, 1.15, 0.12), 3, (0, hub_y, 0.3), m["tape_shell"], t,
                             bevel=None))
        cutters += [tube("c", 0.24, 3, (x, -2.35, -1), m["tape_shell"], t, bevel=None)
                    for x in (-2.0, 2.0)]
        halves.append(soften(cut(half, *cutters), 0.035, 2))
    nose = prism("nose", [(-3.45, -3.19), (3.45, -3.19), (3.1, -1.75), (-3.1, -1.75)], 1.2,
                 (0, 0, 0), m["tape_shell"], t, bevel=None)
    soften(cut(nose, *[tube("c", 0.24, 3, (x, -2.35, -1), m["tape_shell"], t, bevel=None)
                       for x in (-2.0, 2.0)]), 0.05, 2)

    screws = []
    for x, y in ((-4.6, 2.75), (4.6, 2.75), (-4.6, -2.75), (4.6, -2.75), (0, -2.1)):
        top = 1.2 if y == -2.1 else 1.04
        head = tube("screw", 0.17, 0.05, (x, y, top - 0.02), m["alloy"], t, bevel=None, sides=20)
        slots = [box("c", (0.24, 0.05, 1), (x, y, top + 0.005), m["alloy"], t, bevel=None, turn=(0, 0, a))
                 for a in (0.4, 0.4 + math.pi / 2)]
        screws.append(cut(head, *slots))
    join("tape_shell", *halves, nose, *screws)

    # Paper label with an opening around the hubs. The picture is laid over it from above.
    label = prism("tape_label", rounded(9.1, 4.3, 0.22), 0.012, (0, 0.72, 1.04), m["label"], t, bevel=None)
    opening = prism("c", rounded(6.9, 1.72, 0.84), 1, (0, hub_y, 0.7), m["label"], t, bevel=None)
    cut(label, opening)
    picture_uv(label, 9.1, 4.3)

    # Tape packs: the website scales these as the tape plays, so each is 1 cm in radius here.
    for side, name, size in ((-1, "pack_L", 2.45), (1, "pack_R", 1.25)):
        pack = tube(name, 1, 0.3, (side * PITCH, hub_y, 0.42), m["tape_brown"], t, bevel=None, sides=64)
        pack.scale = (size, size, 1)
    for side, name in ((-1, "hub_L"), (1, "hub_R")):
        ring = tube("ring", 0.52, 0.74, (side * PITCH, hub_y, 0.23), m["white"], t, bevel=None)
        ring = soften(cut(ring, tube("c", 0.4, 3, (side * PITCH, hub_y, -1), m["white"], t, bevel=None)), 0.02, 2)
        teeth = [box("tooth", (0.15, 0.11, 0.66), (side * PITCH + 0.34 * math.cos(a), hub_y + 0.34 * math.sin(a), 0.27),
                     m["white"], t, bevel=0.015, turn=(0, 0, a)) for a in [i * math.pi / 3 for i in range(6)]]
        join(name, ring, *teeth)
    return t


def key_icon(kind, at, m, parent):
    """The printed symbol on a key, built from triangles and bars."""
    ink, z, parts = m["black"], 0.012, []

    def tri(x, s=0.26, up=False):
        pts = [(-s, -s), (s, -s), (0, s)] if up else [(-s * 0.8, -s), (s * 0.9, 0), (-s * 0.8, s)]
        parts.append(prism("i", pts, z, (at[0] + x, at[1], at[2]), ink, parent, bevel=None))

    def bar(x, w, h, y=0.0):
        parts.append(box("i", (w, h, z), (at[0] + x, at[1] + y, at[2]), ink, parent, bevel=None))

    if kind == "play":
        tri(0, 0.32)
    elif kind == "ffwd":
        tri(-0.2), tri(0.24)
    elif kind == "rewind":
        tri(-0.24), tri(0.2)
        for p in parts:
            for v in p.data.vertices:
                v.co.x = -v.co.x
            p.data.flip_normals()
    elif kind == "pause":
        bar(-0.16, 0.16, 0.56), bar(0.16, 0.16, 0.56)
    elif kind == "stop":
        bar(-0.42, 0.44, 0.44), bar(0.42, 0.5, 0.1, -0.22), tri(0.42, 0.22, up=True)
        for v in parts[-1].data.vertices:
            v.co.y += 0.08
    return parts


def build_player(m):
    p = root("player")
    W, D, H = 14.0, 24.0, 4.6
    tape_y, well_floor = -3.6, 2.9

    body = box("player_body", (W, D, H), (0, 0, 0.25), m["putty"], p, bevel=None)
    slots = [box("c", (8.4, 0.3, 1), (-1.4, 3.1 + i * 0.72, H - 0.1), m["black"], p, bevel=None) for i in range(11)]
    cut(body,
        box("c", (12.66, 4.2, 4), (0, -11, 2.75), m["putty"], p, bevel=None),         # step for the keys
        box("c", (10.9, 7.3, 4), (0, tape_y, well_floor), m["black"], p, bevel=None),  # well for the tape
        *slots)
    soften(body, 0.22, 4)
    feet = [tube("foot", 0.6, 0.35, (x, y, 0), m["black"], p) for x in (-5.6, 5.6) for y in (-10, 10)]
    plate = box("plate", (12.2, 0.5, 0.05), (0, 1.55, H + 0.24), m["alloy"], p, bevel=0.02)
    join("player_body", body, *feet, plate)

    # Keys move straight down. Origin: middle of the underside.
    names = ("rewind", "play", "ffwd", "stop", "pause")
    for i, kind in enumerate(names):
        x = (i - 2) * 2.52
        cap = box(f"key_{kind}", (2.42, 3.7, 2.5), (x, -11.0, 3.2), m["orange" if kind == "play" else "ivory"], p,
                  bevel=0.16)
        join(f"key_{kind}", cap, *key_icon(kind, (x, -10.6, 5.7), m, p))

    for side, name in ((-1, "spindle_L"), (1, "spindle_R")):
        post = tube(name, 0.24, 1.45, (side * PITCH, tape_y + 0.3, well_floor), m["ivory"], p, bevel=0.08)
        fins = [box("fin", (0.12, 0.62, 1.1), (side * PITCH, tape_y + 0.3, well_floor), m["ivory"], p, bevel=0.02,
                    turn=(0, 0, a)) for a in (0, math.pi / 3, 2 * math.pi / 3)]
        join(name, post, *fins)

    # Lid. Origin: middle of its back edge, so it swings open towards you.
    lid_d, lid_y, lid_z = 8.1, tape_y + 4.05, H + 0.27
    lid = box("player_door", (11.8, lid_d, 0.42), (0, lid_y, lid_z), m["putty"], p, bevel=None, pivot=(0, lid_d / 2, 0))
    lid = soften(cut(lid, box("c", (9.9, 6.0, 2), (0, lid_y - lid_d / 2, lid_z - 1), m["putty"], p, bevel=None)), 0.1)
    box("door_glass", (10.1, 6.2, 0.12), (0, -lid_d / 2, 0.12), m["smoke"], lid, bevel=None)

    volume = tube("knob_volume", 1.15, 0.85, (5.0, 8.9, H + 0.25), m["black"], p, bevel=0.1)
    join("knob_volume", volume, box("mark", (0.12, 0.7, 0.03), (5.0, 9.5, H + 1.09), m["ivory"], p, bevel=None))
    tube("player_led", 0.22, 0.2, (5.0, 4.2, H + 0.22), m["led"], p, bevel=0.1, sides=20)
    collar = tube("jack_ear", 0.55, 0.22, (W / 2 - 0.02, 5.0, 2.7), m["alloy"], p, bevel=None, turn=ACROSS_RIGHT)
    soften(cut(collar, tube("c", 0.2, 2, (W / 2 - 1, 5.0, 2.7), m["black"], p, bevel=None, turn=ACROSS_RIGHT)), 0.04)
    return p


# Scope front, in cm: across from the centre line, up from the bench, and knob radius.
SCOPE_KNOBS = {
    "knob_volts": (3.7, 11.2, 1.35), "knob_time": (8.2, 11.2, 1.35),
    "knob_position": (3.7, 6.0, 0.85), "knob_trigger": (8.2, 6.0, 0.85),
    "knob_intensity": (-8.7, 2.5, 0.8),
}
SCOPE_PANEL = (21.2, 13.4, 0.9)     # width, height, height above the bench
SCOPE_SCREEN = (-4.7, 9.1, 9.0, 7.2)  # centre x, centre z, width, height
SCOPE_JACK, SCOPE_SWITCH, SCOPE_LED = (3.7, 2.5), (-2.6, 2.5), (-4.0, 2.5)


def build_scope(m):
    s = root("scope")
    front = -8.5
    case = box("scope_body", (22.4, 17, 14.6), (0, 0, 0.5), m["enamel"], s, bevel=0.45)
    feet = [tube("foot", 0.8, 0.6, (x, y, 0), m["black"], s) for x in (-9, 9) for y in (-6.5, 6.5)]
    straps = [box("strap", (11, 1.1, 0.35), (0, 0, 15.9), m["black"], s, bevel=0.15),
              *[tube("post", 0.5, 1.1, (x, 0, 15.0), m["alloy"], s) for x in (-4.8, 4.8)]]
    join("scope_body", case, *feet, *straps)

    w, h, base = SCOPE_PANEL
    panel = box("scope_panel", (w, 0.35, h), (0, front - 0.1, base), m["panel"], s, bevel=0.06)
    picture_uv(panel, w, h, front=True)

    x, z, sw, sh = SCOPE_SCREEN
    bezel = prism("scope_bezel", rounded(sw + 1.7, sh + 1.7, 0.9), 0.95, (x, front - 0.2, z), m["black"], s,
                  bevel=None, turn=ACROSS_FRONT)
    hole = prism("c", rounded(sw, sh, 0.55), 3, (x, front, z), m["black"], s, bevel=None, turn=ACROSS_FRONT)
    soften(cut(bezel, hole), 0.12)
    screen = prism("scope_screen", rounded(sw, sh, 0.55), 0.02, (x, front - 0.5, z), m["screen"], s, bevel=None,
                   turn=ACROSS_FRONT)
    picture_uv(screen, sw, sh)

    face = front - 0.27
    for name, (kx, kz, r) in SCOPE_KNOBS.items():
        skirt = tube(name, r, 0.4, (kx, face, kz), m["black"], s, bevel=0.06, turn=ACROSS_FRONT)
        grip = tube("grip", r * 0.74, 1.35, (kx, face, kz), m["black"], s, bevel=None, turn=ACROSS_FRONT, sides=48)
        for i, v in enumerate(grip.data.vertices):      # ribbed edge for the fingers
            if round(math.degrees(math.atan2(v.co.y, v.co.x)) / 7.5) % 2:
                v.co.x, v.co.y = v.co.x * 0.93, v.co.y * 0.93
        soften(grip, 0.05, 2)
        cap = tube("cap", r * 0.56, 0.06, (kx, face - 1.35, kz), m["alloy"], s, bevel=0.02, turn=ACROSS_FRONT)
        mark = box("mark", (0.11, r * 0.5, 0.05), (kx, face - 0.39, kz + r * 0.74), m["ivory"], s, bevel=None,
                   turn=ACROSS_FRONT)
        join(name, skirt, grip, cap, mark)

    kx, kz = SCOPE_SWITCH
    tube("switch_collar", 0.62, 0.25, (kx, face, kz), m["alloy"], s, turn=ACROSS_FRONT)
    tube("switch_power", 0.26, 1.5, (kx, face - 0.1, kz), m["alloy"], s, bevel=0.12, turn=ACROSS_FRONT, sides=20)
    tube("scope_led", 0.3, 0.25, (SCOPE_LED[0], face, SCOPE_LED[1]), m["led"], s, bevel=0.12, turn=ACROSS_FRONT, sides=20)
    kx, kz = SCOPE_JACK
    ring = tube("jack_in", 0.8, 0.9, (kx, face, kz), m["alloy"], s, bevel=None, turn=ACROSS_FRONT)
    soften(cut(ring, tube("c", 0.45, 3, (kx, face - 0.2, kz), m["black"], s, bevel=None, turn=ACROSS_FRONT)), 0.08)
    return s


def build_plug(m):
    """Origin: the shoulder that stops against the socket. Up is the way it pushes in."""
    plug = tube("plug", 0.42, 2.6, (0, 0, 0), m["black"], bevel=0.1)
    for v in plug.data.vertices:
        v.co.z -= 2.6
    pin = tube("pin", 0.17, 1.3, (0, 0, 0), m["alloy"], bevel=0.05, sides=20)
    return join("plug", plug, pin)


def build():
    """Everything is built at the centre. The website decides where things stand."""
    m = palette()
    build_player(m)
    build_tape(m)
    build_scope(m)
    build_plug(m)
    note = prism("note", rounded(8, 8, 0.1), 0.02, (0, 0, 0), m["label"], bevel=None)
    picture_uv(note, 8, 8)
