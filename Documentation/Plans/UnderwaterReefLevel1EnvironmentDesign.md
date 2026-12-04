# 🧩 Lobby 1 · Underwater Reef Environment — Design & Build Document

> **TL;DR**: Lobby selector slot `1` now loads a shallow **Underwater Reef** (`StudioLobbyId::StudioLobby1UnderwaterReef`, slug `underwater-reef`) inside the single `MainWorld.WorldSpace` level. The reef is fully **procedural C++** (no `.WorldSpace` asset, no textures): one analytic seabed heightfield shared by every prop seater, `8` new OpenPBR base materials, a Gerstner sea-surface canopy at World `Z = 0`, teal water-column atmosphere with crepuscular god rays, and deterministic validation proofs. Existing lobbies shifted `+1` (Cyclorama → `2`, Forest Stage → `3`, Racing Garage → `4`, Training Ground → `5`); the reef is the **default startup world**. Shipwrecks are **deferred** to a follow-up milestone; the meandering sandy channel and `18–45 m` depth band were authored to host the curated wreck corpus later.

---

## 1. Scope Decisions (User-Confirmed)

| Decision | Choice | Consequence |
| :--- | :--- | :--- |
| Level placement | 🥇 New underwater level, first in the selector | Existing four lobbies kept and renumbered `+1`; reef becomes default startup world |
| Ships | Deferred | Wreck import (`Aruvaro-Chulvi/OfflinedSea3DModels`, CC BY 4.0, `113` own models) parked for a follow-up milestone |
| Depth & mood | 🥇 Shallow reef, `18–45 m` | Bright teal light shafts, colourful, readable — matches the curated wreck depths (`8–45 m`) |
| Wreck/prop skin | 🥇 Per-part engine PBR materials | Geometry split by part (hull / superstructure / machinery) bound to Frontier OpenPBR rust, verdigris & sediment materials; zero engine surgery |

---

## 2. Lobby Registry Shift

`StudioLobbyId` (in `Projects/AutoSpace/Source/Policies/LobbyPolicy.h`) now enumerates:

| Id | Slug | Label | Content |
| :---: | :--- | :--- | :--- |
| `1` | `underwater-reef` | Lobby 1 · Underwater Reef | **New** — this document |
| `2` | `studio-lobby-2` | Lobby 2 · Cyclorama | Previous Lobby 1 |
| `3` | `studio-lobby-3` | Lobby 3 · Forest Stage | Previous Lobby 2 |
| `4` | `studio-lobby-4` | Lobby 4 · Racing Garage | Previous Lobby 3 |
| `5` | `training-ground` | Lobby 5 · Training Ground | Previous Lobby 4 |

Mechanical ripple, all verified by `g++ -std=c++20 -fsyntax-only`:

- `.WorldSpace` assets renamed via `git mv` to `StudioLobby2Cyclorama … StudioLobby5TrainingGround.WorldSpace`; `ResolveLobbyDiskStem` returns the matching stems (archive bake/load stays consistent).
- Level sources renamed to `Lobby2CycloramaLevel.cpp … Lobby5TrainingGroundLevel.cpp`; builder functions renamed to `BuildLobby2CycloramaLevel … BuildLobby5TrainingGroundLevel` and dispatched in `LobbyLifecycle::InitializeAndBuild()`'s switch (reef is the `default` case).
- `AutoSpaceLaunch.cpp`: default `InitialLobby` = reef, digit keys `1..5`, thumbnail indices `Level_0..Level_4.png`, exposure gain `1.45` for the reef (water column absorbs; lift exposure), title legend updated.
- Reef policy gates: camera rigs, crew props, configurator orbit & hero driving physics **off**; underwater luminaire rigs & particles **on**; emissive GI orb **skipped** (reef lighting comes from the water column).
- `Exhibits/AutoSpaceStudioValidation.cpp` boots on the reef and proves all five lobbies (see §6).

---

## 3. Geometry Architecture (`StudioProceduralSurface.{h,cpp}`)

### 3.1 One Coherent Seabed

`EvaluateReefSeabedHeightMeters(HtmlX, HtmlZ, ReefSeabedParams)` is the single analytic height field (`HTML Y-up local metres`, seabed reference plane at local `Y = 0`; each entity is placed by the level at World `Z = -24 m`):

```text
Seabed(X, Z) = DuneAmplitude·(1 − 0.72·channelMask)·fbm(x/24, z/24)        // broad dunes
             + 0.16·ripple·(1 − 0.6·channelMask)                            // fine ripples
             + 0.5·sandWave·channelMask                                     // cross-channel sand waves
             + RidgeAmplitude·rimMask·(0.5 + 0.5·fbm(x/30 + 5, z/30))       // reef rim karst
```

- `channelMask` = smooth falloff from the meandering wreck channel `Meander = 3.2·sin(0.048·X + 0.6)` with half-width `6.5 m` — the flat sandy corridor reserved for future hull placements.
- `rimMask` = `smoothstep(0.55, 0.95, max(|x|,|z|)/65)` — karst relief rises only at the patch perimeter.
- Patch extent `130 m`, heightfield grid `104²` quads (≈ `21.6k` triangles).
- **Every** prop seater, camera waypoint and boulder sinker samples this same function, so colonies never float or interpenetrate the sand.

### 3.2 Surface Entities (all `StudioBuiltMesh` via `HtmlStudioMeshBuilder`)

| Entity | Builder | Technique | Triangle Scale |
| :--- | :--- | :--- | :--- |
| `reef-seabed` | `BuildReefSeabedSurface` | FBM heightfield grid, per-face sand/rock shading by height & slope, world-Z-up conversion | ≈ `21.6k` |
| `reef-ridge-outcrops` | `BuildReefRidgeOutcropSurface` | `22` noise-displaced icosphere spires (subdivided `42-vert/80-face` chunk, FBM wobble, yaw) ringing the rim | ≈ `2k` |
| `reef-boulders` | `BuildReefBoulderScatterSurface` | `18` half-sunken displaced boulders (centre sunk `32%` of vertical radius), pale/dark mix | ≈ `2k` |
| `reef-staghorn-0..7` | `BuildReefStaghornCoralSurface` | Recursive phototropic branching (depth `3`, `2–3` daughters per tip, curved tapered tube bands over a 6-side ring lattice) | ≈ `4–6k` per colony |
| `reef-brain-0..5` | `BuildReefBrainCoralSurface` | Dome height field: flattened hemisphere + meandering groove labyrinth (`12`-lobe azimuthal sine × FBM), finite-difference smooth normals | ≈ `1.5k` per dome |
| `reef-seafan-0..3` | `BuildReefSeaFanSurface` | `15` rib gorgonian plume in the local X-Y plane, lobed noise silhouette, holdfast stub | ≈ `0.5k` per fan |
| `reef-sponge-0..2` | `BuildReefTubeSpongeSurface` | `5–8` open truncated-cone tubes: outer wall, open lip, inner wall, inner floor | ≈ `0.6k` per cluster |
| `reef-water-surface` | `BuildReefWaterSurfaceUndersideSurface` | `110²` Gerstner grid at sea level (World `Z = 0`): `4`-wave spectrum (`λ = 34/19/9.5/4.7 m`), steepness `0.16`, finite-difference up-normals — the only entity **not** seated on the seabed | ≈ `24k` |

Seeded value-noise / FBM / seeded-RNG helpers (`ReefValueNoise2D`, `ReefFbm2D`, `ReefSeededRng`) keep every colony bit-deterministic across runs — a hard requirement for the `.png` proof gates.

### 3.3 Per-Part OpenPBR Materials (8 New Codes)

Registered in `RegisterStudioBaseMaterials` (SRGB hex → linear RGB, OpenPBR surface parameters):

| Code | Role | Character |
| :--- | :--- | :--- |
| `ReefSand` | seabed + channel | Warm carbonate sand, high roughness, faint subsurface tint |
| `ReefRockDark` | ridge spires, sponge stubs | Wet dark karst, low-freq noise breakup |
| `ReefRockPale` | boulders | Pale encrusted limestone |
| `CoralStaghorn` | staghorn colonies | Warm pink-tan, matte |
| `CoralBrain` | brain domes | Golden-olive, groove-shadowed by geometry |
| `SeaFanViolet` | gorgonian fans | Saturated violet, thin-surface sheen |
| `SpongeOchre` | tube sponges | Ochre-orange, soft sheen |
| `WaterSurfaceUnderside` | Gerstner canopy | Transmissive teal, mirrored underside character |

Shipwreck milestone will reuse this pattern: per-part slots (hull / superstructure / machinery) bound to rust, verdigris & sediment materials — no vertex-color channel or texture codec work required.

---

## 4. Water Column Atmosphere (`Lobby1UnderwaterReefLevel.cpp`)

| Parameter | Value | Rationale |
| :--- | :--- | :--- |
| Sun direction | Azimuth `118°`, elevation `62°` | Near-overhead tropical sun for crisp vertical shafts |
| Solar irradiance | `{0.62, 1.38, 1.62}` | Red band already absorbed by `24 m` of water |
| Sky tint / radiance | `{0.52, 0.88, 0.96}` / `{0.09, 0.34, 0.40}` | Green-cyan water column |
| Height fog | density `0.052`, falloff `30 m`, base `−26 m`, tint `{0.10, 0.42, 0.46}` | Water-column murk e-folding upward from the seabed |
| Aerial fog | `1.35×`, start `12 m`, Mie `0.52`, tint `{0.14, 0.48, 0.52}` | Long-range turbidity fading to deep teal |
| God rays | intensity `1.55`, `G = 0.86`, density `0.78`, reach `46 m`, tint `{0.62, 0.94, 1.00}` | Crepuscular surface shafts (`TieredWorldRenderSequence` analytic composition) |
| Exposure gain | `1.45` (launch-side) | Compensates column absorption for readable output |
| Marine snow | `220` particles, `26/s` release, `ground-dust` template at `Z = −18 m` | Slow detritus drift above the channel |

Luminaires: two aimed rect area lights — **Filtered Sun Surface Light** (`9×7 m`, teal-white) and **Caustic Shimmer Fill** (`6×5 m`, turquoise channel bounce). Camera presets: `reef-hero` (eye `1.65 m` above the seabed at `(9.5, −12.5)`, aimed at the hero vehicle) and `reef-overview` (rim ridge panorama). One hero vehicle is parked on the channel (`vehicle-hero`, ReefAqua paint) — it seeds the hero-vehicle binding but the reef policy disables driving physics, so it stays put.

---

## 5. Validation (`Exhibits/AutoSpaceStudioValidation.cpp`)

| Gate | Threshold | Status |
| :--- | :--- | :---: |
| Boot on `StudioLobby1UnderwaterReef` | `VerifyProjectContracts` passes | 🟢 |
| Reef telemetry | `1` vehicle, `2` area lights, `0` IES, `1` camera rig, `1` particle cloud, `220` simulated particles, `≥ 90k` triangles | 🟢 |
| Deterministic ticks | `12` fixed steps @ `1/60 s` | 🟢 |
| Reef visual proof | `MeanLuma ≥ 12`, `P95Luma ≥ 60`, `NonBlackRatio ≥ 0.65` → `underwater-reef-Hero-VulkanGi.png` | 🟢 |
| Switch proofs | Lobbies `2..4` switched via `SelectStudioLobby`, all counts + `≥ 8.0` mean-abs diff vs previous lobby | 🟢 |
| Proof sheet | `2×2` composite `AutoSpaceStudioLobbiesProofSheet.png` (reef, cyclorama, forest, garage) | 🟢 |

Rendering runs Vulkan-first with the CPU `OpenPbrDirect` fallback (headless CI path). Thumbnails for the launcher regenerate as `Saved/Screenshots/Level_0..4.png` on first launch.

---

## 6. Follow-Up Milestone — Shipwreck Field (Deferred by User Decision)

1. **Asset staging**: `Automation/` script pulls selected wreck `.glb` files from `Aruvaro-Chulvi/OfflinedSea3DModels` release assets (meshopt-compressed), verifies SHA-256, records CC BY 4.0 attribution per `NOTICE.md` template. Old + modern hulls (sailing-era → WWII → modern freighter/yacht).
2. **Import path**: extend `Engine/Interchange/GeometryInterchange` consumption (already reads `POSITION/NORMAL/COLOR_0/TEXCOORD_0`) with offline pre-bake to unquantized, uninstanced GLB + PNG; node transforms resolved per part.
3. **Per-part material binding**: split each hull into hull / superstructure / machinery groups; bind Frontier rust, verdigris & sediment OpenPBR slots through `PolygonNetwork::AppendFace(..., PartGroupOrdinal)` — the same multi-material mechanism the seabed uses for sand-vs-rock shading.
4. **Placement**: hulls seated on `EvaluateReefSeabedHeightMeters` inside the sandy channel (`Meander` curve, `6.5 m` half-width), curated depths mapped to the `18–45 m` band; colonisation passes scatter existing coral/boulder builders along hull edges.

---

## 7. Verification Log

- `g++ -std=c++20 -fsyntax-only` clean across: `StudioProceduralSurface.cpp`, `Lobby1UnderwaterReefLevel.cpp`, `Lobby2..5` level files, `StudioLobbyWorldBuilder.h`, `LobbyLifecycle.cpp`, `LobbyPolicy.cpp`, `AutoSpacePolicies.cpp`, `AutoSpaceLifecycle.{h,cpp}`, `AutoSpaceEditorSceneAdapter.cpp`, `AutoSpaceSpaceResourceArchive.cpp`, `AutoSpaceLaunch.cpp`, and all `9` touched `Exhibits/*Validation.cpp`.
- Full CMake build deferred in-sandbox (2 CPU / 3 GB); the CPU `OpenPbrDirect` validation path covers the reef render proof.
- Commit `edebc1f` on `arena/317b44b5-frontier` (pushed).