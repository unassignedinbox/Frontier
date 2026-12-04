"""Parametric ship geometry: lofted hulls, rounded tubes, sails, rods and boxes.

Coordinate frame (metres, glTF convention):
    +X  toward the bow
    +Y  up
    +Z  starboard
    Y = 0 is the still-water line. The keel sits at y = -draft.
"""

from dataclasses import dataclass

import numpy as np
import trimesh


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=float) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def normalize(v):
    v = np.asarray(v, dtype=float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


@dataclass
class HullSpec:
    length: float            # overall length of the hull loft (m)
    beam: float              # maximum moulded breadth (m)
    depth: float             # keel to sheer at midships (m)
    draft: float             # keel depth below the waterline (m)
    bow_q: float = 0.6       # section-shape exponent at the bow (lower = fuller)
    stern_q: float = 0.6     # section-shape exponent at the stern
    rocker: float = 0.0      # keel rise at both ends (m)
    sheer_bow: float = 0.0   # extra sheer rise at the bow (m)
    sheer_stern: float = 0.0 # extra sheer rise at the stern (m)
    bilge: float = 0.8       # cross-section roundness (lower = boxier)
    flare: float = 0.0       # bow flare factor (fraction of extra breadth at sheer)
    tumblehome: float = 0.0  # inward lean of the topsides at the sheer (fraction)
    transom: float = 0.0     # stern transom half-width fraction (0 = pointed)
    stem_overhang: float = 0.0  # forward lean of the stem at the sheer (m)
    stations: int = 180
    sections: int = 30       # vertices per side of each section

    # ------------------------------------------------------------------ shape
    def half_profile(self, s):
        """Half-breadth at station s in [0, 1] (0 = stern, 1 = bow), at the waterline scale."""
        s = np.asarray(s, dtype=float)
        q = self.stern_q * (1.0 - s) + self.bow_q * s
        prof = np.sin(np.pi * s) ** q
        if self.transom > 0.0:
            w = 1.0 - smoothstep(0.0, 0.14, s)
            prof = prof * (1.0 - w) + self.transom * w
        prof = np.maximum(prof, 0.002)
        return 0.5 * self.beam * prof

    def keel_y(self, s):
        s = np.asarray(s, dtype=float)
        return -self.draft + self.rocker * (2.0 * s - 1.0) ** 2

    def sheer_y(self, s):
        s = np.asarray(s, dtype=float)
        x = 2.0 * s - 1.0
        return ((self.depth - self.draft)
                + self.sheer_bow * np.clip(x, 0.0, None) ** 2
                + self.sheer_stern * np.clip(-x, 0.0, None) ** 2)

    def section_half(self, s, t):
        """Half-breadth at station s and fraction t (0 = keel, 1 = sheer)."""
        h = self.half_profile(s) * np.sin(0.5 * np.pi * t) ** self.bilge
        h = h * (1.0 - self.tumblehome * t ** 2)
        h = h * (1.0 + self.flare * (t ** 2) * smoothstep(0.5, 1.0, s))
        return h

    def points(self, s, t, side):
        """World positions for arrays (s, t, side). side = -1, 0 or +1."""
        s = np.asarray(s, dtype=float)
        t = np.asarray(t, dtype=float)
        side = np.asarray(side, dtype=float)
        keel = self.keel_y(s)
        sheer = self.sheer_y(s)
        y = keel + t * (sheer - keel)
        z = side * self.section_half(s, t)
        x = (self.length * (s - 0.5)
             + self.stem_overhang * t ** 2 * smoothstep(0.7, 1.0, s))
        return np.stack([x, y, z], axis=-1)

    def sheer_point(self, x, side):
        """Point on the sheer line at longitudinal position x (m, midships = 0)."""
        s = x / self.length + 0.5
        return self.points(s, 1.0, side)

    def deck_half(self, x):
        s = x / self.length + 0.5
        return float(self.section_half(s, 1.0))

    def hull_point(self, x, t, side):
        s = x / self.length + 0.5
        return self.points(s, t, side)

    # ------------------------------------------------------------------ mesh
    def build(self):
        """Return (hull_mesh, deck_mesh). The hull has no deck; deck is a separate mesh."""
        NS, K = self.stations, self.sections
        W = 2 * K + 1
        s = np.linspace(0.0, 1.0, NS)
        k = np.arange(-K, K + 1)
        t = np.abs(k) / K
        S = np.repeat(s[:, None], W, axis=1)
        T = np.repeat(t[None, :], NS, axis=0)
        SD = np.repeat(np.sign(k)[None, :], NS, axis=0).astype(float)
        P = self.points(S, T, SD)
        V = P.reshape(-1, 3)
        idx = np.arange(NS * W).reshape(NS, W)
        a = idx[:-1, :-1]
        b = idx[:-1, 1:]
        c = idx[1:, :-1]
        d = idx[1:, 1:]
        F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3),
                            np.stack([b, c, d], -1).reshape(-1, 3)])

        # Orient side grid: starboard sheer faces should point +Z.
        # Orient the side grid: faces on the starboard flank near midships must point +Z.
        tri = V[F]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        cen = tri.mean(axis=1)
        sel = np.where((np.abs(cen[:, 0]) < 1.0) & (cen[:, 2] > 0.5 * self.beam * 0.4))[0]
        if np.sum(n[sel][:, 2]) < 0:
            F = F[:, ::-1]

        base = NS * W
        centres = [V[idx[0]].mean(axis=0), V[idx[-1]].mean(axis=0)]
        V = np.vstack([V, np.array(centres)])
        for i, ring in ((0, idx[0]), (NS - 1, idx[-1])):
            cid = base + (0 if i == 0 else 1)   # centre vertex index for this cap
            n_ring = len(ring)
            fan = np.array([(cid, ring[j], ring[(j + 1) % n_ring]) for j in range(n_ring)])
            tri = V[fan]
            nn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            want = -1.0 if i == 0 else 1.0
            if np.sum(nn[:, 0]) * want < 0:
                fan = fan[:, ::-1]
            F = np.vstack([F, fan])

        hull = trimesh.Trimesh(vertices=V, faces=F, process=False)

        # Deck: quads between port and starboard sheer points, with its own vertices.
        dV = []
        dF = []
        for i in range(NS):
            dV.append(V[idx[i, 0]])
            dV.append(V[idx[i, W - 1]])
        dV = np.array(dV)
        for i in range(NS - 1):
            p0, p1 = 2 * i, 2 * i + 1
            q0, q1 = 2 * (i + 1), 2 * (i + 1) + 1
            dF.append((p0, q0, q1))
            dF.append((p0, q1, p1))
        dF = np.array(dF)
        tri = dV[dF]
        nn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        if np.sum(nn[:, 1]) < 0:
            dF = dF[:, ::-1]
        deck = trimesh.Trimesh(vertices=dV, faces=dF, process=False)
        return hull, deck

    def hull_colors(self, verts, under, boot, above, boot_top=0.55,
                    strake=0.0, strake_height=0.18, seed=7):
        """Per-vertex hull colours: antifouling below the waterline, boot-top band, topsides."""
        y = verts[:, 1]
        under = np.asarray(under, float) / 255.0
        boot = np.asarray(boot, float) / 255.0
        above = np.asarray(above, float) / 255.0
        w_under = 1.0 - smoothstep(-0.05, 0.05, y)
        w_boot = smoothstep(boot_top - 0.12, boot_top - 0.02, y) * (1.0 - smoothstep(boot_top, boot_top + 0.12, y))
        col = np.zeros((len(verts), 3))
        col[:] = above
        col = col * (1 - w_boot)[:, None] + boot * w_boot[:, None]
        col = col * (1 - w_under)[:, None] + under * w_under[:, None]
        rng = np.random.default_rng(seed)
        shade = 1.0 + 0.035 * rng.standard_normal(len(verts))
        if strake > 0.0:
            shade = shade * (1.0 + strake * np.sin(np.pi * y / strake_height) ** 2 - strake * 0.5)
        col = np.clip(col * shade[:, None], 0.0, 1.0)
        rgba = np.concatenate([col, np.ones((len(verts), 1))], axis=1)
        return (rgba * 255).astype(np.uint8)


# ---------------------------------------------------------------- generic parts

def rings_mesh(rings, cap=True):
    """Close a stack of equal-length rings (arrays of shape (n, 3)) into a tube."""
    rings = [np.asarray(r, float) for r in rings]
    n = len(rings[0])
    V = np.vstack(rings)
    F = []
    for i in range(len(rings) - 1):
        for j in range(n):
            a = i * n + j
            b = i * n + (j + 1) % n
            c = (i + 1) * n + j
            d = (i + 1) * n + (j + 1) % n
            F.append((a, c, b))
            F.append((b, c, d))
    F = np.array(F)
    if cap:
        extra = []
        base = len(V)
        for ring_i, flip in ((0, True), (len(rings) - 1, False)):
            cen = rings[ring_i].mean(axis=0)
            cid = base + len(extra)
            extra.append(cen)
            off = ring_i * n
            fan = []
            for j in range(n):
                p, q = off + j, off + (j + 1) % n
                fan.append((cid, q, p) if flip else (cid, p, q))
            F = np.vstack([F, np.array(fan)])
        V = np.vstack([V, np.array(extra)])
    m = trimesh.Trimesh(vertices=V, faces=F, process=False)
    _orient_outward(m)
    return m


def _orient_outward(mesh):
    """Make the mesh winding outward using the signed volume if closed, else leave as is."""
    try:
        if mesh.is_watertight and mesh.volume < 0:
            mesh.invert()
    except Exception:
        pass


def superellipse_ring(c, u, v, a, b, n=2.0, sides=32):
    th = np.linspace(0.0, 2.0 * np.pi, sides, endpoint=False)
    ct, st = np.cos(th), np.sin(th)
    cs = np.sign(ct) * np.abs(ct) ** (2.0 / n)
    ss = np.sign(st) * np.abs(st) ** (2.0 / n)
    c = np.asarray(c, float)
    return c[None, :] + a * cs[:, None] * np.asarray(u, float)[None, :] + b * ss[:, None] * np.asarray(v, float)[None, :]


def box(center, size):
    m = trimesh.creation.box(extents=np.asarray(size, float))
    m.apply_translation(np.asarray(center, float))
    return m


def cylinder_between(p0, p1, r, sides=8):
    p0 = np.asarray(p0, float)
    p1 = np.asarray(p1, float)
    d = p1 - p0
    L = np.linalg.norm(d)
    ax = d / max(L, 1e-9)
    ref = np.array([0.0, 0.0, 1.0]) if abs(ax[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = normalize(np.cross(ax, ref))
    v = np.cross(ax, u)
    t0 = np.array([0.0, 1.0])
    ang = np.linspace(0.0, 2 * np.pi, sides, endpoint=False)
    ring0 = p0[None, :] + r * (np.cos(ang)[:, None] * u[None, :] + np.sin(ang)[:, None] * v[None, :])
    ring1 = ring0 + d[None, :]
    return rings_mesh([ring0, ring1], cap=True)


def polyline_tube(points, radius, sides=8):
    """Tube swept along a polyline with parallel-transport frames."""
    P = np.asarray(points, float)
    n = len(P)
    r = np.broadcast_to(np.asarray(radius, float), (n,))
    tang = np.gradient(P, axis=0)
    tang = normalize(tang)
    ref = np.array([0.0, 0.0, 1.0])
    u = normalize(np.cross(tang[0], ref))
    if np.linalg.norm(u) < 1e-6:
        u = np.array([1.0, 0.0, 0.0])
    rings = []
    ang = np.linspace(0.0, 2 * np.pi, sides, endpoint=False)
    for i in range(n):
        if i > 0:
            u = u - tang[i] * np.dot(u, tang[i])
            u = normalize(u)
        v = np.cross(tang[i], u)
        ring = P[i][None, :] + r[i] * (np.cos(ang)[:, None] * u[None, :] + np.sin(ang)[:, None] * v[None, :])
        rings.append(ring)
    return rings_mesh(rings, cap=True)


def sail(tl, tr, bl, br, bulge=0.6, nu=12, nv=10):
    """Billowed sail panel between four corners. Double-sided."""
    tl, tr, bl, br = [np.asarray(p, float) for p in (tl, tr, bl, br)]
    nrm = normalize(np.cross(tr - tl, bl - tl))
    U, Vv = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    top = (1 - U)[..., None] * tl + U[..., None] * tr
    bot = (1 - U)[..., None] * bl + U[..., None] * br
    P = (1 - Vv)[..., None] * top + Vv[..., None] * bot
    P = P + bulge * (np.sin(np.pi * U) * np.sin(np.pi * Vv))[..., None] * nrm
    V = P.reshape(-1, 3)
    idx = np.arange(nu * nv).reshape(nv, nu)
    a = idx[:-1, :-1]
    b = idx[:-1, 1:]
    c = idx[1:, :-1]
    d = idx[1:, 1:]
    F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
    F = np.vstack([F, F[:, ::-1]])
    m = trimesh.Trimesh(vertices=V, faces=F, process=False)
    return m


def water_plane(size=900.0, n=160, amp=0.12, seed=3):
    """Gently rolling sea surface centred on the origin at y = 0."""
    x = np.linspace(-size / 2, size / 2, n)
    X, Z = np.meshgrid(x, x)
    rng = np.random.default_rng(seed)
    Y = np.zeros_like(X)
    for _ in range(7):
        kx, kz = rng.uniform(-0.35, 0.35, 2)
        ph = rng.uniform(0, 2 * np.pi)
        Y += amp * np.sin(kx * X + kz * Z + ph) * rng.uniform(0.4, 1.0)
    Y *= np.clip(1.0 - (np.hypot(X, Z) / (size * 0.5)) ** 4, 0, 1)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    idx = np.arange(n * n).reshape(n, n)
    a = idx[:-1, :-1]
    b = idx[:-1, 1:]
    c = idx[1:, :-1]
    d = idx[1:, 1:]
    F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
    m = trimesh.Trimesh(vertices=V, faces=F, process=False)
    m.fix_normals()
    return m
