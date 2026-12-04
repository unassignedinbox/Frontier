# Ships — procedural ship designer

Parametric, code-built ship models for the water level. All ships are generated
from a hull loft (smooth cross-sections with bilge, flare, tumblehome, rocker and
sheer curves) plus rigging and superstructure. Units are metres, Y is up, bow is +X,
starboard is +Z, and the waterline is y = 0.

| Design (`shipgen/designs.py`) | Era | Length | Notes |
| --- | --- | --- | --- |
| `galleon` | c. 1600 | 45 m | Forecastle and sterncastle, gunports, stern windows, three masts, shrouds, bowsprit |
| `steam_tramp` | c. 1900 | 77 m | Steam cargo ship, funnel with band, bridge with window rows, portholes, plate seams, derricks, hatches, rails |
| `container_ship` | modern | 240 m | Bulbous bow, aft accommodation with window band, ~400 deck containers, plate seams |
| `stern_trawler` | modern | 35 m | Wheelhouse with glazing, radar, stern gallows, net drum, portholes, plate seams |

## Outputs
- `Models/<design>.glb` — ship only, for import into an engine or DCC tool
- `Scenes/<design>_on_water.glb` — ship with a rolling sea surface (generated; git-ignored)
- `Previews/<design>_3q.png` and `_side.png` — software renders for review

## Build
```
python3 -m venv .venv && . .venv/bin/activate
pip install numpy trimesh scipy pillow
python build_ships.py                 # all designs
python build_ships.py galleon --no-preview
```

## Known limitations (detail pass 2)
- Detail is geometric (window rows, portholes, plate-seam shading). There are still no photographic textures, decals, or weathering maps.
- Sails are flat, evenly billowed panels; no cloth folds or patched textures yet.
- Superstructures are still rounded blocks; the trawler wheelhouse and galleon castles read as boxy.
- No photographic textures: colour is per-vertex (paint, waterline, strake shading) with mild noise.
- Rigging is simplified (shrouds and stays only; no ratlines or running rigging).
- Previews are a simple software rasterizer, not a game-engine render.

## Credits
Procedural geometry is original to this repository. No third-party models are included.
