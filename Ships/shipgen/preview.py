"""Headless software preview: Gouraud-shaded z-buffer with sun, sky and distance fog.

Used to inspect ship silhouettes without a GPU or display. Not part of the game build.
"""

import math

import numpy as np
from PIL import Image

from .geometry import normalize


def _vertex_colors(mesh, default):
    """Return (n_vertices, 3) colours in 0..1 for a mesh (vertex colours, face colours, or default)."""
    vis = mesh.visual
    n = len(mesh.vertices)
    try:
        if vis.kind == "vertex" and vis.vertex_colors is not None and len(vis.vertex_colors) == n:
            return np.asarray(vis.vertex_colors)[:, :3] / 255.0
    except Exception:
        pass
    try:
        if vis.kind == "face" and vis.face_colors is not None and len(vis.face_colors) == len(mesh.faces):
            fc = np.asarray(vis.face_colors)[:, :3] / 255.0
            acc = np.zeros((n, 3))
            cnt = np.zeros((n, 1))
            np.add.at(acc, mesh.faces.reshape(-1), np.repeat(fc, 3, axis=0))
            np.add.at(cnt, mesh.faces.reshape(-1), 1)
            return acc / np.maximum(cnt, 1)
    except Exception:
        pass
    return np.tile(np.asarray(default, float)[None, :], (n, 1))


def render(parts, out_path, az_deg=35.0, el_deg=10.0, dist=120.0, target=(0.0, 3.0, 0.0),
           width=1280, height=720, fov_deg=32.0):
    """parts: list of (trimesh.Trimesh, default_rgb_0_1). Writes a PNG."""
    az, el = math.radians(az_deg), math.radians(el_deg)
    target = np.asarray(target, float)
    eye = target + dist * np.array([math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)])
    fwd = normalize(target - eye)
    right = normalize(np.cross(fwd, [0.0, 1.0, 0.0]))
    up = np.cross(right, fwd)
    focal = 0.5 * height / math.tan(math.radians(fov_deg) / 2)

    sun = normalize([0.55, 0.75, 0.35])
    sky_top = np.array([0.36, 0.55, 0.82])
    sky_hor = np.array([0.78, 0.84, 0.88])
    fog_col = sky_hor

    rows = np.linspace(0, 1, height)[:, None]
    bg = (sky_top[None, :] * (1 - rows[:, :, None] ** 0.5) + sky_hor[None, :] * rows[:, :, None] ** 0.5)
    color = np.repeat(bg, width, axis=1).reshape(height, width, 3)
    zbuf = np.full((height, width), np.inf)

    for mesh, default in parts:
        V = np.asarray(mesh.vertices, float)
        N = np.asarray(mesh.vertex_normals, float)
        C = _vertex_colors(mesh, default)
        rel = V - eye
        cx = rel @ right
        cy = rel @ up
        cz = rel @ fwd
        # back-face-aware vertex lighting
        view = normalize(eye - V)
        flip = np.sum(N * view, axis=1) < 0
        Nl = np.where(flip[:, None], -N, N)
        lam = np.clip(Nl @ sun, 0.0, 1.0)
        sky = 0.5 + 0.5 * Nl[:, 1]
        light = 0.22 + 0.85 * lam[:, None] * np.array([1.0, 0.97, 0.9])[None, :] + 0.25 * sky[:, None] * np.array([0.5, 0.65, 0.85])[None, :]
        shaded = np.clip(C * light, 0.0, 1.0)

        px = width / 2 + focal * cx / np.maximum(cz, 1e-3)
        py = height / 2 - focal * cy / np.maximum(cz, 1e-3)
        F = np.asarray(mesh.faces)
        ok = np.all(cz[F] > 0.5, axis=1)
        for f in F[ok]:
            x = px[f]
            y = py[f]
            zz = cz[f]
            x0, x1, x2 = x
            y0, y1, y2 = y
            minx = max(int(math.floor(min(x))), 0)
            maxx = min(int(math.ceil(max(x))), width - 1)
            miny = max(int(math.floor(min(y))), 0)
            maxy = min(int(math.ceil(max(y))), height - 1)
            if minx > maxx or miny > maxy:
                continue
            den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if abs(den) < 1e-12:
                continue
            xs, ys = np.meshgrid(np.arange(minx, maxx + 1) + 0.5, np.arange(miny, maxy + 1) + 0.5)
            l0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / den
            l1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / den
            l2 = 1.0 - l0 - l1
            eps = -1e-4
            inside = (l0 >= eps) & (l1 >= eps) & (l2 >= eps)
            if not inside.any():
                continue
            depth = l0 * zz[0] + l1 * zz[1] + l2 * zz[2]
            zs = zbuf[miny:maxy + 1, minx:maxx + 1]
            upd = inside & (depth < zs)
            if not upd.any():
                continue
            zs[upd] = depth[upd]
            cols = (l0[..., None] * shaded[f[0]] + l1[..., None] * shaded[f[1]] + l2[..., None] * shaded[f[2]])
            sub = color[miny:maxy + 1, minx:maxx + 1]
            sub[upd] = cols[upd]

    # distance fog toward the horizon colour
    finite = np.isfinite(zbuf)
    fog = np.zeros_like(zbuf)
    fog[finite] = 1.0 - np.exp(-np.clip(zbuf[finite] - dist * 0.9, 0, None) / (dist * 6.0))
    color = color * (1 - fog[..., None]) + fog_col[None, None, :] * fog[..., None]
    img = (np.clip(color, 0, 1) ** (1 / 1.05) * 255).astype(np.uint8)
    Image.fromarray(img).save(out_path)
    return out_path
