"""Build every ship design to GLB and render previews.

Usage:  python build_ships.py [design ...] [--no-preview]
Outputs:
    Models/<design>.glb   the ship alone (metres, Y up, waterline at y = 0)
    Scenes/<design>_on_water.glb  the ship on a rolling sea surface
    Previews/<design>_3q.png, Previews/<design>_side.png
"""

import os
import sys
import time

import numpy as np
import trimesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from shipgen.designs import DESIGNS, water_mesh  # noqa: E402
from shipgen.preview import render  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


def export_scene(parts, path, extra=None):
    scene = trimesh.Scene()
    for name, mesh in parts:
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    for name, mesh in (extra or []):
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    scene.export(path)


def main(argv):
    preview = "--no-preview" not in argv
    names = [a for a in argv if not a.startswith("--")] or list(DESIGNS)
    os.makedirs(os.path.join(HERE, "Models"), exist_ok=True)
    os.makedirs(os.path.join(HERE, "Scenes"), exist_ok=True)
    os.makedirs(os.path.join(HERE, "Previews"), exist_ok=True)
    water = water_mesh()
    for name in names:
        t0 = time.time()
        parts = DESIGNS[name]()
        ship_bounds = np.vstack([m.bounds for _, m in parts])
        length = ship_bounds[1, 0] - ship_bounds[0, 0]
        export_scene(parts, os.path.join(HERE, "Models", f"{name}.glb"))
        export_scene(parts, os.path.join(HERE, "Scenes", f"{name}_on_water.glb"), extra=[("Sea", water)])
        print(f"{name}: {len(parts)} parts, length {length:.1f} m, built in {time.time() - t0:.1f}s", flush=True)
        if preview:
            pp = [(m, (0.6, 0.6, 0.6)) for _, m in parts]
            wp = [(water, (0.13, 0.33, 0.38))]
            target = (0.0, 0.5 * (ship_bounds[0, 1] + ship_bounds[1, 1]) * 0.6, 0.0)
            dist = max(length * 1.35, 40.0)
            render(wp + pp, os.path.join(HERE, "Previews", f"{name}_3q.png"),
                   az_deg=-35, el_deg=14, dist=dist, target=target)
            render(wp + pp, os.path.join(HERE, "Previews", f"{name}_side.png"),
                   az_deg=0, el_deg=4, dist=dist * 1.1, target=target)
            print(f"  previews written ({time.time() - t0:.1f}s)", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
