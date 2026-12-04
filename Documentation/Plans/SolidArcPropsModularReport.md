# SolidArc Parametric Props Library & Modular `.solidarc` Component System

## Executive Summary

All remaining procedural studio and motorsport garage props in AutoSpace have been authored as manifold B-rep CAD assemblies inside **SolidArc**, alongside a general-purpose **Modular Parametric Component** architecture saved directly in Frontier's unified `.solidarc` container format.

Key accomplishments:

1. **12 SolidArc Studio & Garage Props (`Content/SolidArc/Props/*.solidarc`)** — Every former procedural prop across Lobbies 1, 2, and 3 is now authored in SolidArc (`Engine/Workspaces/ParametricSketcher/Document/SolidArcPropLibrary.{h,cpp}`) with manifold B-rep geometry (`SoundCondition = true`), parametric controls, and live Colour Channels, totaling **8.7 MB** across all 12 compact `.solidarc` containers.
2. **Modular Parametric Components (`Content/SolidArc/ModularComponents/*.solidarc`)** — Implemented `Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.{h,cpp}` supporting:
   - **Typed Controls**: `Scalar` dimensions (meters), `Integer` counts, `Toggle` booleans, and `Choice` selectors.
   - **Conditional Boolean Visibility Gates**: Recursive `GateToggleKey` chains so toggling a boolean dynamically exposes or hides dependent controls and rebuilds the B-rep geometry (demonstrated on **`ModularStaircase.solidarc`**: toggling `RailingEnabled` exposes/hides `RailingSide`, `RailingHeight`, `HandrailRadius`, `PostRadius`, `MidRailEnabled`, and nested `MidRailCount`).
   - **Live Colour Channels**: Named RGB + Roughness + Metallic + Surface Finish (`Metal`, `Brushed`, `Plastic`, `Paint`) channels bound to body subsets and rendered in real time through studio-lit MatCap synthesis (`ConstructSketcherColourMatcap` in `SketcherMatcap.{h,cpp}`), persisted losslessly in `[Appearance.ColourChannels]` and `[ModularComponent]` inside `.solidarc`.
   - **Authoring & Promotion**: Users can promote any custom SolidArc document into a modular `.solidarc` component, author new controls/gates/colour channels in the SolidArc Inspector (`ConstructModularComponentCard`), and export directly to `.solidarc`.
3. **AutoSpace Runtime Integration** — Replaced procedural props across `Lobby1CycloramaLevel.cpp`, `Lobby2ForestStageLevel.cpp`, and `Lobby3RacingGarageLevel.cpp` with `ConstructSolidArcPropSurface` and `ConstructSolidArcModularSurface`, including placing `ModularStaircase.solidarc` and `ModularShelvingRack.solidarc` in the Lobby 3 Racing Garage.

---

## Visual Proof — GPU Vulkan MatCap Renders

### All 12 SolidArc Studio & Garage Props (4×3 Contact Sheet)

![SolidArc 12 Studio & Garage Props Contact Sheet](../../Exhibits/Images/SolidArcProps/SolidArcPropsSuiteSheet.png)

### Modular Components & Conditional Controls Proof Sheet

Top row (left to right):
1. **Default `ModularStaircase.solidarc`** — 10 oak treads, steel side stringers + landing columns, brushed stainless railing on both sides (`RailingEnabled = true`).
2. **`RailingEnabled = false`** — Conditional railing controls (`RailingSide`, `RailingHeight`, `HandrailRadius`, `PostRadius`, `MidRailEnabled`, `MidRailCount`) dynamically hidden and railing B-rep geometry cleanly stripped.
3. **Customized `ModularStaircase`** — 14 wider/thicker treads (`StepCount=14`, `StepWidth=1.55m`, `StepLength=0.34m`, `StepThickness=0.080m`), Left-side railing only, 3 mid rails, and live Colour Channel overrides (brushed steel treads, crimson stringers, safety-yellow railing).

Bottom row (left to right):
4. **`ModularSafetyRailing.solidarc`** — Safety-yellow tubular guard rail with steel kick-plate.
5. **`ModularShelvingRack.solidarc`** — Default 4-shelf static industrial steel-and-oak shelving rack.
6. **Customized `ModularShelvingRack`** — 6 shelves, `CastorsEnabled = true` (swivel castors revealed), cobalt-blue accent colour channel.

![SolidArc Modular Components Proof Sheet](../../Exhibits/Images/SolidArcProps/ModularComponentsProofSheet.png)

### Selected High-Resolution Hero Renders (960×640 GPU MatCap)

| Modular Staircase | Hydraulic 4-Post Car Lift |
| :---: | :---: |
| ![ModularStaircase Hero](../../Exhibits/Images/SolidArcProps/ModularStaircase_Hero.png) | ![HydraulicCarLift Hero](../../Exhibits/Images/SolidArcProps/HydraulicCarLift_Hero.png) |

| Rolling Mechanic Tool Chest | Mechanics Pegboard Workbench |
| :---: | :---: |
| ![RollingToolChest Hero](../../Exhibits/Images/SolidArcProps/RollingToolChest_Hero.png) | ![MechanicsWorkbench Hero](../../Exhibits/Images/SolidArcProps/MechanicsWorkbench_Hero.png) |

| Studio Effects Wind Fan | Telemetry Diagnostic Cabinet |
| :---: | :---: |
| ![StudioWindFan Hero](../../Exhibits/Images/SolidArcProps/StudioWindFan_Hero.png) | ![DiagnosticCabinet Hero](../../Exhibits/Images/SolidArcProps/DiagnosticCabinet_Hero.png) |

### AutoSpace Vulkan GI Runtime Proof (All 3 Studio & Garage Lobbies)

![AutoSpace Studio & Garage Lobbies Proof Sheet](../../Exhibits/Images/AutoSpace/AutoSpaceStudioLobbiesProofSheet.png)

---

## Asset Inventory & Quantitative Audit

### 12 SolidArc Studio & Garage Props (`Content/SolidArc/Props/`)

| # | Container File | Category | Bodies | B-Rep Faces | Poly Tris | Controls | Colour Channels | Size (KB) | Manifold Audit |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | `TetheringWorkstation.solidarc` | Studio Prop | 23 | 151 | 3,156 | 5 | 5 | 491.9 | PASS |
| 2 | `FlightCaseCluster.solidarc` | Studio Prop | 14 | 103 | 2,566 | 5 | 4 | 386.4 | PASS |
| 3 | `StudioWindFan.solidarc` | Studio Prop | 40 | 175 | 5,446 | 4 | 5 | 745.4 | PASS |
| 4 | `StudioCutterFlag.solidarc` | Studio Prop | 10 | 65 | 4,420 | 3 | 3 | 557.7 | PASS |
| 5 | `HydraulicCarLift.solidarc` | Garage Prop | 34 | 305 | 10,732 | 6 | 5 | 1,485.6 | PASS |
| 6 | `RollingToolChest.solidarc` | Garage Prop | 38 | 282 | 5,848 | 5 | 4 | 901.4 | PASS |
| 7 | `ServiceToolCart.solidarc` | Garage Prop | 24 | 144 | 3,946 | 5 | 5 | 564.4 | PASS |
| 8 | `MechanicsWorkbench.solidarc` | Garage Prop | 36 | 292 | 16,150 | 6 | 7 | 2,089.2 | PASS |
| 9 | `AirCompressorRig.solidarc` | Garage Prop | 19 | 92 | 3,792 | 4 | 6 | 510.7 | PASS |
| 10 | `RacingTireRack.solidarc` | Garage Prop | 34 | 161 | 4,814 | 5 | 6 | 672.2 | PASS |
| 11 | `DiagnosticCabinet.solidarc` | Garage Prop | 10 | 72 | 2,194 | 4 | 4 | 313.6 | PASS |
| 12 | `SafetyCableRamp.solidarc` | Garage Prop | 4 | 20 | 330 | 4 | 3 | 60.2 | PASS |

### 3 Modular Parametric Components (`Content/SolidArc/ModularComponents/`)

| Container File | Key Controls | Conditional Boolean Gates | Colour Channels | Size (KB) |
| :--- | :--- | :--- | :--- | :-: |
| `ModularStaircase.solidarc` | `StepLength`, `StepWidth`, `StepThickness`, `StepCount`, `RiserHeight`, `RailingSide`, `RailingHeight`, `HandrailRadius`, `PostRadius`, `MidRailCount`, `StringerThickness`, `StringerDepth`, `LandingDepth` | `RailingEnabled` → 5 railing controls (`MidRailEnabled` → `MidRailCount`); `StringersEnabled` → 2 stringer controls; `LandingEnabled` → `LandingDepth` | `TreadColour`, `StringerColour`, `RailingColour` | 961.0 |
| `ModularSafetyRailing.solidarc` | `SpanLength`, `RailingHeight`, `PostCount`, `PostRadius`, `HandrailRadius`, `MidRailCount`, `KickPlateHeight` | `MidRailEnabled` → `MidRailCount`; `KickPlateEnabled` → `KickPlateHeight` | `RailYellowColour`, `KickPlateColour` | 186.0 |
| `ModularShelvingRack.solidarc` | `RackWidth`, `RackDepth`, `RackHeight`, `ShelfCount`, `ShelfThickness`, `CastorHeight` | `CastorsEnabled` → `CastorHeight`; `BackBraceEnabled` | `FrameSteelColour`, `ShelfWoodColour`, `AccentColour` | 748.0 |

---

## Architecture Overview

- **Unified `.solidarc` Container Persistence**:
  - `SketcherDocumentCodec.{h,cpp}` serializes `[Appearance.ColourChannels]` and `[ModularComponent]` (controls, gate keys, choice lists, colour channels, bound body keys/prefixes) into Tier 1 UTF-8 TOML right above `# === FRONTIER_BINARY_BOUNDARY ===`.
  - `SolidArcContainerCodec.{h,cpp}` decodes `Appearance` and `ModularComponent` into `SolidArcRuntimeDocument` alongside `EmbeddedGeometrySpace` and `EmbeddedParametricCurves`.
- **Live GPU MatCap Colour Channels**:
  - `SketcherMatcap.{h,cpp}` adds `SketcherSurfaceFinish`, `SketcherColourChannel`, and `ConstructSketcherColourMatcap` reusing the studio lighting solver so custom RGB/roughness/metallic/finish edits update the viewport texture array immediately with zero shader changes.
- **SolidArc Inspector Panel**:
  - `ConstructModularComponentCard` in `SketcherInterface.cpp` provides preset loading for all 15 built-in modular components & props, dynamically filtered grouped controls via `QueryModularControlVisible`, live RGB/Finish/Roughness colour channel pickers, custom control/gate/colour authoring, **Promote Document to Modular Component**, and one-click **Save Modular Component (.solidarc)**.

---

## Verification Summary

| Validation Suite | Result | Details |
| :--- | :---: | :--- |
| `SolidArcModularPropValidation` | **PASS** | 12/12 props + 3/3 modular components manifold-verified, `.solidarc` round-tripped, conditional railing toggle & colour channels proven, custom promotion verified, GPU SwiftShader MatCap contact sheets & heroes rendered. |
| `SketcherDocumentValidation` | **PASS** | `Passed=10 Failed=0` (document schema, undo/redo history, TOML roundtrip parity). |
| `SolidArcUnifiedContainerValidation` | **PASS** | `ALL 7 VALIDATION SUITES PASSED` (binary container, BSDF exact sign agreement, STEP→SolidArc). |
| `AutoSpaceStudioValidation` | **PASS** | All 3 AutoSpace Lobbies load the 12 SolidArc props + `ModularStaircase.solidarc` + `ModularShelvingRack.solidarc`, verified both headless (`Passed=23 Failed=0`) and with full Vulkan GI renders. |
