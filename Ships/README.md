# Ships — procedural ship designer

Parametric, code-built ship models for the water level. All ships are generated
from a hull loft (smooth cross-sections with bilge, flare, tumblehome, rocker and
sheer curves) plus rigging and superstructure. Units are metres, Y is up, bow is +X,
starboard is +Z, and the waterline is y = 0.

| Design (`shipgen/designs.py`) | Era | Length | Notes |
| --- | --- | --- | --- |
| `viking_longship` | c. 9th–11th century | 24 m | Clinker strakes, square sail, oars, shields, dragon stem |
| `galleon` | c. 1600 | 45 m | Forecastle and sterncastle, gunports, three masts, shrouds, bowsprit |
| `steam_tramp` | c. 1900 | 77 m | Steam cargo ship, funnel with band, bridge, derricks, hatches, rails |
| `container_ship` | modern | 240 m | Bulbous bow, aft accommodation, ~400 deck containers |
| `stern_trawler` | modern | 35 m | Wheelhouse, radar, stern gallows, net drum |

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

## Known limitations (first pass)
- Sails are flat, evenly billowed panels; no cloth folds or patched textures yet.
- Superstructures are rounded blocks; the trawler wheelhouse and galleon castles still read as boxy.
- No photographic textures: colour is per-vertex (paint, waterline, strake shading) with mild noise.
- Rigging is simplified (shrouds and stays only; no ratlines or running rigging).
- Previews are a simple software rasterizer, not a game-engine render.

## Credits
Procedural geometry is original to this repository. No third-party models are included.
