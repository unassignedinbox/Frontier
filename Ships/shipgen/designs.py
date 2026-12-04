"""Five ship designs spanning ancient to modern. All dimensions are metres.

Each design returns a list of named parts: (name, trimesh.Trimesh) with colours baked in.
The hull sits with its waterline at y = 0.
"""

import numpy as np
import trimesh

from .geometry import (HullSpec, box, cylinder_between, polyline_tube, rings_mesh,
                       sail, superellipse_ring, water_plane)


def paint(mesh, rgb):
    rgba = np.array([*rgb, 255], dtype=np.uint8)
    mesh.visual.face_colors = np.tile(rgba, (len(mesh.faces), 1))
    return mesh


def hull_and_deck(spec, under, boot, above, deck_rgb, strake=0.0, boot_top=0.5):
    hull, deck = spec.build()
    hull.visual.vertex_colors = spec.hull_colors(hull.vertices, under, boot, above,
                                                 boot_top=boot_top, strake=strake)
    paint(deck, deck_rgb)
    return hull, deck


def deck_y(spec, x):
    return float(spec.sheer_y(x / spec.length + 0.5))


def block(stations, n=3.2, sides=28):
    """Superstructure block. stations = [(x, y0, y1, half_width), ...] ordered along x."""
    rings = []
    for x, y0, y1, hw in stations:
        c = np.array([x, 0.5 * (y0 + y1), 0.0])
        rings.append(superellipse_ring(c, [0, 0, 1], [0, 1, 0], hw, 0.5 * (y1 - y0), n, sides))
    return rings_mesh(rings, cap=True)


def funnel(x, y0, y1, r0, r1, rz_scale=1.0, sides=28, steps=8):
    rings = []
    for i in range(steps + 1):
        f = i / steps
        y = y0 + f * (y1 - y0)
        r = r0 + f * (r1 - r0)
        c = np.array([x, y, 0.0])
        rings.append(superellipse_ring(c, [1, 0, 0], [0, 0, 1], r, r * rz_scale, 2.2, sides))
    return rings_mesh(rings, cap=True)


def disk_y(center, radius, height=0.05, sides=16):
    m = trimesh.creation.cylinder(radius=radius, height=height, sections=sides)
    m.apply_translation(center)
    return m


# =========================================================== 1. Viking longship
def longship():
    spec = HullSpec(length=24.0, beam=4.6, depth=1.6, draft=0.75, bow_q=0.5, stern_q=0.5,
                    rocker=0.5, sheer_bow=0.9, sheer_stern=0.9, bilge=0.38, flare=0.1,
                    stem_overhang=0.6, stations=180, sections=26)
    hull, deck = hull_and_deck(spec, under=(58, 38, 28), boot=(28, 22, 18),
                               above=(128, 84, 50), deck_rgb=(160, 118, 72),
                               strake=0.22, boot_top=0.45)
    parts = [("hull", hull), ("deck", deck)]

    # Square sail: six alternating red and cream panels hung from a yard
    ytop, ybot, hl, hb = 10.2, 2.2, 5.3, 4.6
    n = 6
    for k in range(n):
        z0 = -hl + 2 * hl * k / n
        z1 = -hl + 2 * hl * (k + 1) / n
        b0 = -hb + 2 * hb * k / n
        b1 = -hb + 2 * hb * (k + 1) / n
        p = sail([0.0, ytop, z0], [0.0, ytop, z1], [0.0, ybot, b0], [0.0, ybot, b1], bulge=0.9)
        paint(p, (150, 38, 34) if k % 2 == 0 else (226, 212, 176))
        parts.append((f"sail_{k}", p))

    # Mast and yard
    mast = polyline_tube([[0, 0.3, 0], [0, 6.0, 0], [0, 11.2, 0]], [0.16, 0.1, 0.06])
    parts.append(("mast", paint(mast, (96, 70, 46))))
    yard = cylinder_between([0, ytop + 0.05, -hl - 0.2], [0, ytop + 0.05, hl + 0.2], 0.075)
    parts.append(("yard", paint(yard, (96, 70, 46))))

    # Painted shields along the sheer, alternating
    red, cream = [], []
    for i, x in enumerate(np.linspace(-9.2, 9.2, 10)):
        for side in (-1, 1):
            p = spec.sheer_point(x, side)
            c = [x, p[1] + 0.05, side * (abs(p[2]) + 0.02)]
            m = disk_y(c, 0.22, 0.05)
            m.apply_transform(_rot_z_to_x(side))
            (red if (i + (side > 0)) % 2 == 0 else cream).append(m)
    parts.append(("shields_red", paint(trimesh.util.concatenate(red), (168, 40, 34))))
    parts.append(("shields_cream", paint(trimesh.util.concatenate(cream), (222, 206, 160))))

    # Oars: a row per side, blades in the water
    oars = []
    for x in np.linspace(-9.5, 9.5, 10):
        for side in (-1, 1):
            p0 = spec.sheer_point(x, side) + np.array([0, 0.25, 0])
            p1 = np.array([x, -0.55, side * (abs(p0[2]) + 2.6)])
            oars.append(cylinder_between(p0, p1, 0.045, sides=6))
    parts.append(("oars", paint(trimesh.util.concatenate(oars), (176, 134, 84))))

    # Steering oar on the starboard quarter
    so = cylinder_between([-11.4, 0.4, 3.9], [-12.0, -1.6, 5.4], 0.07, sides=6)
    parts.append(("steer_oar", paint(so, (120, 88, 56))))

    # Dragon-style stem curling up from the keel
    pts = [[11.8, -0.3, 0], [12.1, 0.5, 0], [12.0, 1.4, 0], [11.5, 2.3, 0], [10.9, 2.9, 0], [10.6, 3.5, 0]]
    stem = polyline_tube(pts, np.linspace(0.2, 0.09, len(pts)), sides=8)
    parts.append(("stem", paint(stem, (60, 40, 28))))
    return parts


def _rot_z_to_x(side):
    """Rotate a disk (axis along Y by default) so its axis points along Z."""
    m = np.eye(4)
    m[:3, :3] = trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0])[:3, :3]
    return m


# =========================================================== 2. Galleon (Age of Sail)
def galleon():
    L = 44.0
    spec = HullSpec(length=L, beam=12.0, depth=6.5, draft=4.0, bow_q=0.6, stern_q=0.45,
                    rocker=0.35, sheer_bow=0.9, sheer_stern=1.3, bilge=0.42, flare=0.22,
                    tumblehome=0.08, transom=0.7, stem_overhang=1.5, stations=180, sections=26)
    hull, deck = hull_and_deck(spec, under=(118, 30, 28), boot=(30, 25, 22),
                               above=(54, 36, 26), deck_rgb=(170, 130, 88),
                               boot_top=0.5)
    parts = [("hull", hull), ("deck", deck)]

    # Forecastle and sterncastle
    dy = lambda x: deck_y(spec, x)
    hw = lambda x, f: float(spec.deck_half(x)) * f
    fc = [(11.0, dy(11) - 0.2, dy(11) + 2.4, hw(11, 0.9)),
          (16.0, dy(16) - 0.2, dy(16) + 2.4, hw(16, 0.86)),
          (18.6, dy(18.6) - 0.2, dy(18.6) + 2.2, hw(18.6, 0.8))]
    parts.append(("forecastle", paint(block(fc), (72, 52, 38))))
    sc1 = [(-21.6, dy(-21.6) - 0.2, dy(-21.6) + 2.7, hw(-21.6, 0.9)),
           (-12.0, dy(-12.0) - 0.2, dy(-12.0) + 2.7, hw(-12.0, 0.88)),
           (-11.5, dy(-11.5) - 0.2, dy(-11.5) + 2.5, hw(-11.5, 0.8))]
    parts.append(("sterncastle_low", paint(block(sc1), (72, 52, 38))))
    sc2 = [(-20.5, dy(-20.5) + 2.4, dy(-20.5) + 5.0, hw(-20.5, 0.72)),
           (-15.0, dy(-15.0) + 2.4, dy(-15.0) + 5.0, hw(-15.0, 0.7)),
           (-14.6, dy(-14.6) + 2.4, dy(-14.6) + 4.6, hw(-14.6, 0.6))]
    parts.append(("sterncastle_high", paint(block(sc2), (72, 52, 38))))

    # Gunports
    gp = []
    for x in np.linspace(-14, 14, 15):
        for side in (-1, 1):
            p = spec.hull_point(x, 0.55, side)
            gp.append(box([x, p[1], side * (abs(p[2]) + 0.04)], [0.9, 0.55, 0.12]))
    parts.append(("gunports", paint(trimesh.util.concatenate(gp), (18, 14, 10))))

    # Masts with two square sails each
    masts = [
        dict(name="fore", x=8.5, top=dy(8.5) + 28.0, hl=8.0, yards=(dy(8.5) + 10.5, dy(8.5) + 21.5)),
        dict(name="main", x=-3.5, top=dy(-3.5) + 30.0, hl=9.4, yards=(dy(-3.5) + 11.0, dy(-3.5) + 23.0)),
        dict(name="mizzen", x=-16.5, top=dy(-16.5) + 22.0, hl=5.8, yards=(dy(-16.5) + 9.0, dy(-16.5) + 16.5)),
    ]
    for m in masts:
        x, top = m["x"], m["top"]
        base = dy(x)
        pole = polyline_tube([[x, base - 0.5, 0], [x, base + 0.5 * (top - base), 0], [x, top, 0]],
                             [0.42, 0.28, 0.12], sides=10)
        parts.append((f"mast_{m['name']}", paint(pole, (96, 70, 46))))
        hl = m["hl"]
        for yi, yy in enumerate(m["yards"]):
            yard = cylinder_between([x, yy, -hl - 0.4], [x, yy, hl + 0.4], 0.2, sides=8)
            parts.append((f"yard_{m['name']}_{yi}", paint(yard, (96, 70, 46))))
        # Sails: one hangs between each yard and the one below it (or the deck)
        bottoms = [base + 1.6, m["yards"][0] + 1.2]
        tops = list(m["yards"])
        for si, (yt, yb) in enumerate(zip(tops, bottoms)):
            p = sail([x, yt - 0.2, -hl], [x, yt - 0.2, hl], [x, yb, -hl * 0.82], [x, yb, hl * 0.82],
                     bulge=1.8, nu=10, nv=8)
            paint(p, (222, 212, 180))
            parts.append((f"sail_{m['name']}_{si}", p))
        # Shrouds to the hull sides
        rig = []
        for dx in (-1.6, -0.5, 0.5, 1.6):
            xs = x + dx * 1.2
            for side in (-1, 1):
                tgt = np.array([xs, dy(xs) + 0.1, side * (spec.deck_half(xs) * 0.92)])
                rig.append(cylinder_between([x, top - 4.0, 0.0], tgt, 0.045, sides=5))
        parts.append((f"shrouds_{m['name']}", paint(trimesh.util.concatenate(rig), (58, 48, 38))))

    # Bowsprit and forestay
    bsp = polyline_tube([[19.0, dy(19.0) + 0.6, 0], [30.0, dy(19.0) + 3.6, 0]], [0.42, 0.14], sides=10)
    parts.append(("bowsprit", paint(bsp, (96, 70, 46))))
    fst = cylinder_between([8.5, masts[0]["top"] - 0.5, 0], [30.0, dy(19.0) + 3.5, 0], 0.05, sides=5)
    parts.append(("forestay", paint(fst, (58, 48, 38))))

    # Rudder
    rud = box([-L / 2 + 0.6, -spec.draft * 0.55, 0], [0.7, 4.0, 1.2])
    parts.append(("rudder", paint(rud, (60, 40, 28))))
    return parts


# =========================================================== 3. Steam tramp (c. 1900)
def steam_tramp():
    L = 76.0
    spec = HullSpec(length=L, beam=11.5, depth=7.2, draft=5.0, bow_q=0.5, stern_q=0.75,
                    rocker=0.4, sheer_bow=1.3, sheer_stern=0.5, bilge=0.36, flare=0.3,
                    tumblehome=0.04, transom=0.35, stem_overhang=0.6, stations=200, sections=26)
    hull, deck = hull_and_deck(spec, under=(118, 34, 28), boot=(30, 28, 26),
                               above=(26, 26, 28), deck_rgb=(92, 80, 66), boot_top=0.5)
    parts = [("hull", hull), ("deck", deck)]
    dy = lambda x: deck_y(spec, x)
    hw = lambda x, f: float(spec.deck_half(x)) * f
    buff = (196, 180, 146)

    fc = [(26.0, dy(26) - 0.2, dy(26) + 2.4, hw(26, 0.9)), (33.0, dy(33) - 0.2, dy(33) + 2.4, hw(33, 0.82)),
          (35.0, dy(35) - 0.2, dy(35) + 2.0, hw(35, 0.7))]
    parts.append(("forecastle", paint(block(fc), buff)))
    br1 = [(-4.5, dy(-4.5) - 0.2, dy(-4.5) + 3.6, hw(-4.5, 0.92)), (6.5, dy(6.5) - 0.2, dy(6.5) + 3.6, hw(6.5, 0.92))]
    br2 = [(-3.0, dy(-3.0) + 3.4, dy(-3.0) + 6.0, hw(-3.0, 0.8)), (4.8, dy(4.8) + 3.4, dy(4.8) + 6.0, hw(4.8, 0.8))]
    br3 = [(-1.5, dy(-1.5) + 6.0, dy(-1.5) + 8.0, hw(-1.5, 0.55)), (3.0, dy(3.0) + 6.0, dy(3.0) + 8.0, hw(3.0, 0.55))]
    parts.append(("bridge_lower", paint(block(br1), buff)))
    parts.append(("bridge_upper", paint(block(br2), buff)))
    parts.append(("bridge_top", paint(block(br3), buff)))

    # Funnel with a red band, slightly raked by a second ring set
    fy0 = dy(-12.0)
    parts.append(("funnel", paint(funnel(-12.0, fy0 - 0.5, fy0 + 9.0, 1.9, 1.75, 0.9), (22, 22, 24))))
    parts.append(("funnel_band", paint(funnel(-12.0, fy0 + 7.6, fy0 + 9.4, 1.96, 1.92, 0.9), (168, 30, 26))))

    # Masts with derricks
    for name, x, top in (("fore", 23.0, 19.5), ("main", -27.0, 19.0)):
        base = dy(x)
        pole = polyline_tube([[x, base - 0.5, 0], [x, base + 0.5 * (top - base), 0], [x, base + top, 0]],
                             [0.3, 0.2, 0.1], sides=8)
        parts.append((f"mast_{name}", paint(pole, (50, 48, 46))))
        parts.append((f"crosstree_{name}", paint(cylinder_between([x, base + top - 2.0, -1.8], [x, base + top - 2.0, 1.8], 0.09), (50, 48, 46))))
        for side in (-1, 1):
            boom = cylinder_between([x, base + 9.0, 0], [x + 8.0 * (1 if name == "fore" else -1), base + 2.5, side * 6.0], 0.13, sides=6)
            parts.append((f"derrick_{name}_{side}", paint(boom, (50, 48, 46))))

    # Hatches with coamings and covers
    for hx in (16.0, -20.0):
        cov = box([hx, dy(hx) + 0.25, 0], [6.4, 0.22, spec.deck_half(hx) * 1.2])
        coam = box([hx, dy(hx) + 0.12, 0], [6.8, 0.3, spec.deck_half(hx) * 1.25])
        parts.append((f"hatch_cover_{hx}", paint(cov, (120, 96, 66))))
        parts.append((f"hatch_coaming_{hx}", paint(coam, (40, 36, 34))))

    # Lifeboats on the boat deck
    lb = []
    for side in (-1, 1):
        lb.append(box([-1.0, dy(-1.0) + 6.2, side * 6.2], [5.6, 1.0, 1.8]))
    parts.append(("lifeboats", paint(trimesh.util.concatenate(lb), (226, 226, 220))))

    # Rail along the sheer line
    xs = np.linspace(-L / 2 + 6.0, L / 2 - 6.0, 70)
    for side in (-1, 1):
        pts = [[x, dy(x) + 1.0, side * (spec.deck_half(x) * 0.99)] for x in xs]
        parts.append((f"rail_{side}", paint(polyline_tube(pts, 0.05, sides=5), (30, 30, 32))))
    return parts


# =========================================================== 4. Modern container ship
def container_ship():
    L = 240.0
    spec = HullSpec(length=L, beam=32.0, depth=21.0, draft=12.5, bow_q=0.5, stern_q=0.35,
                    rocker=0.6, sheer_bow=2.2, sheer_stern=1.2, bilge=0.22, flare=0.35,
                    tumblehome=0.0, transom=0.9, stem_overhang=0.0, stations=220, sections=24)
    hull, deck = hull_and_deck(spec, under=(150, 36, 30), boot=(24, 24, 28),
                               above=(196, 201, 206), deck_rgb=(92, 94, 96), boot_top=0.8)
    parts = [("hull", hull), ("deck", deck)]

    # Bulbous bow
    bulb = trimesh.creation.icosphere(subdivisions=3, radius=1.0)
    bulb.vertices *= np.array([6.0, 3.0, 4.6])
    bulb.apply_translation([L / 2 - 2.0, -spec.draft + 3.1, 0.0])
    bulb.visual.face_colors = np.tile([196, 201, 206, 255], (len(bulb.faces), 1))
    parts.append(("bulbous_bow", bulb))

    dy = lambda x: deck_y(spec, x)
    hw = lambda x, f: float(spec.deck_half(x)) * f

    # Aft accommodation tiers and bridge
    acc = [(-112.0, dy(-112) - 0.3, dy(-112) + 3.2, hw(-112, 0.95)),
           (-97.0, dy(-97) - 0.3, dy(-97) + 3.2, hw(-97, 0.95)),
           (-96.5, dy(-96.5) - 0.3, dy(-96.5) + 3.0, hw(-96.5, 0.9))]
    parts.append(("accom_1", paint(block(acc), (226, 228, 230))))
    t2 = [(-110.5, dy(-110.5) + 3.0, dy(-110.5) + 6.4, hw(-110.5, 0.85)),
          (-99.0, dy(-99) + 3.0, dy(-99) + 6.4, hw(-99, 0.85))]
    parts.append(("accom_2", paint(block(t2), (226, 228, 230))))
    t3 = [(-109.0, dy(-109) + 6.2, dy(-109) + 9.4, hw(-109, 0.7)),
          (-101.0, dy(-101) + 6.2, dy(-101) + 9.4, hw(-101, 0.7))]
    parts.append(("accom_3", paint(block(t3), (226, 228, 230))))
    t4 = [(-107.5, dy(-107.5) + 9.2, dy(-107.5) + 11.6, hw(-107.5, 0.55)),
          (-102.5, dy(-102.5) + 9.2, dy(-102.5) + 11.6, hw(-102.5, 0.55))]
    parts.append(("bridge", paint(block(t4), (226, 228, 230))))
    # Bridge window band
    wb = [(-107.4, dy(-107.4) + 10.0, dy(-107.4) + 10.8, hw(-107.4, 0.56)),
          (-102.6, dy(-102.6) + 10.0, dy(-102.6) + 10.8, hw(-102.6, 0.56))]
    parts.append(("bridge_windows", paint(block(wb, n=4.0), (30, 40, 52))))

    # Funnel with company band
    fy = dy(-104.0) + 11.6
    parts.append(("funnel", paint(funnel(-104.5, fy - 0.5, fy + 17.0, 4.2, 3.8, 1.25), (180, 28, 32))))
    parts.append(("funnel_top", paint(funnel(-104.5, fy + 15.8, fy + 17.2, 4.25, 4.0, 1.25), (26, 26, 28))))

    # Containers stacked on deck
    rng = np.random.default_rng(11)
    palette = [(196, 36, 30), (28, 84, 150), (232, 232, 232), (36, 128, 66), (226, 130, 30), (72, 72, 74), (212, 190, 40)]
    box_colors = {}
    cont_meshes = {c: [] for c in range(len(palette))}
    for x0 in np.arange(-92.0, 96.0, 12.2):
        xc = x0 + 6.1
        for z in (-4.88, -2.44, 0.0, 2.44, 4.88, -7.32, 7.32):
            for side_z in ((1,) if z == 0.0 else (-1, 1)):
                zz = z if z == 0.0 else side_z * abs(z)
                for tier in range(4):
                    yb = dy(xc) + 0.6 + tier * 2.6
                    if abs(zz) + 1.22 > spec.deck_half(xc) - 0.5:
                        continue
                    c = int(rng.integers(len(palette)))
                    cont_meshes[c].append(box([xc, yb + 1.3, zz], [12.1, 2.56, 2.44]))
    for c, lst in cont_meshes.items():
        if lst:
            parts.append((f"containers_{c}", paint(trimesh.util.concatenate(lst), palette[c])))

    # Forward mast with antennae
    xm = 84.0
    base = dy(xm)
    pole = polyline_tube([[xm, base, 0], [xm, base + 22.0, 0]], [0.45, 0.2], sides=8)
    parts.append(("mast", paint(pole, (60, 60, 62))))
    return parts


# =========================================================== 5. Stern trawler (modern fishing)
def trawler():
    L = 34.0
    spec = HullSpec(length=L, beam=8.6, depth=5.0, draft=3.4, bow_q=0.4, stern_q=0.6,
                    rocker=0.5, sheer_bow=0.8, sheer_stern=0.25, bilge=0.32, flare=0.45,
                    tumblehome=0.0, transom=0.85, stem_overhang=0.9, stations=180, sections=24)
    hull, deck = hull_and_deck(spec, under=(170, 30, 30), boot=(24, 24, 26),
                               above=(234, 234, 230), deck_rgb=(120, 118, 112), boot_top=0.45)
    parts = [("hull", hull), ("deck", deck)]
    dy = lambda x: deck_y(spec, x)
    hw = lambda x, f: float(spec.deck_half(x)) * f
    white = (236, 236, 232)

    # Wheelhouse and upper wheelhouse
    wh = [(3.0, dy(3.0) - 0.2, dy(3.0) + 3.0, hw(3.0, 0.82)), (9.6, dy(9.6) - 0.2, dy(9.6) + 3.0, hw(9.6, 0.8))]
    wh2 = [(5.0, dy(5.0) + 2.9, dy(5.0) + 4.5, hw(5.0, 0.62)), (9.0, dy(9.0) + 2.9, dy(9.0) + 4.5, hw(9.0, 0.62))]
    parts.append(("wheelhouse", paint(block(wh), white)))
    parts.append(("wheelhouse_top", paint(block(wh2), white)))
    win = box([9.86, dy(9.6) + 2.2, 0], [0.12, 1.0, hw(9.6, 1.4)])
    parts.append(("windows", paint(win, (28, 34, 42))))

    # Radar mast and scanner
    rm = polyline_tube([[7.0, dy(7.0) + 4.5, 0], [7.0, dy(7.0) + 9.5, 0]], [0.13, 0.06], sides=6)
    parts.append(("radar_mast", paint(rm, (200, 200, 205))))
    parts.append(("radar_scanner", paint(box([7.0, dy(7.0) + 9.8, 0], [1.9, 0.25, 0.5]), (210, 212, 214))))

    # Stern gallows (A-frame over the stern)
    g = [[-12.0, dy(-12) - 0.2, -3.8], [-12.4, dy(-12) + 4.6, -3.2], [-12.7, dy(-12) + 5.8, 0.0],
         [-12.4, dy(-12) + 4.6, 3.2], [-12.0, dy(-12) - 0.2, 3.8]]
    parts.append(("gallows", paint(polyline_tube(g, 0.13, sides=8), (182, 184, 186))))

    # Net drum and winches
    parts.append(("net_drum", paint(cylinder_between([-8.0, dy(-8.0) + 1.0, -2.6], [-8.0, dy(-8.0) + 1.0, 2.6], 1.0, sides=16), (150, 150, 152))))
    wins = [box([-1.5, dy(-1.5) + 0.7, s * 2.8], [2.0, 1.4, 1.1]) for s in (-1, 1)]
    parts.append(("winches", paint(trimesh.util.concatenate(wins), (150, 150, 152))))

    # Rail along the sheer
    xs = np.linspace(-L / 2 + 3.0, L / 2 - 3.0, 50)
    for side in (-1, 1):
        pts = [[x, dy(x) + 0.9, side * (spec.deck_half(x) * 0.99)] for x in xs]
        parts.append((f"rail_{side}", paint(polyline_tube(pts, 0.05, sides=5), (60, 60, 62))))
    return parts


DESIGNS = {
    "viking_longship": longship,
    "galleon": galleon,
    "steam_tramp": steam_tramp,
    "container_ship": container_ship,
    "stern_trawler": trawler,
}


def water_mesh():
    m = water_plane(size=1400.0, n=200, amp=0.10)
    m.visual.vertex_colors = np.tile(np.array([34, 84, 98, 255], np.uint8), (len(m.vertices), 1))
    return m
