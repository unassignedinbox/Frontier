# SolidArc Modular Props — Procedural Prop Library Saved As `.solidarc`

> Status: implementing on `arena/8d90efad-frontier`, based on `eosclient0003-ctrl/Frontier` branch
> `arena/29fff9cb-frontier` (imported into this branch; proof images and heavy content binaries trimmed).

## 1. Requirement

Every prop in SolidArc is procedural — authored by parameter, never frozen geometry. Modular
components must be saveable as `.solidarc` with their driving parameters intact, so the same prop
can be rebuilt at any size later. Worked example from the request: a stair whose tread length,
width, thickness, and step count are parameters; a boolean adds a railing, and enabling it reveals
more railing controls; parts carry colour channels.

## 2. Mechanism

| Piece | Mechanism |
| :--- | :--- |
| Parameter system | `SolidArcModularProps.{h,cpp}` — per-prop parameter descriptors (scalar / integer / boolean / choice), each with unit, range, default, group, and an enclosing-boolean key. A parameter gated by a boolean is hidden (and ignored by the builder) while that boolean is off. |
| Instances | `ModularPropInstance` holds scalar, integer, boolean, choice, and colour readings keyed by parameter key. Validation clamps every reading to its descriptor range and normalises colour hex. |
| Colour channels | Named channels per prop (e.g. stair `Tread`, `Stringer`, `Railing`). Each channel stores an `#RRGGBB` reading in the file and maps to a built-in MatCap for the SolidArc viewport. |
| Builders | One procedural builder per prop driving the existing Sketcher document API (`DrawSketcherSketch`, `ExtrudeSketcherSketch`, `PipeSketcherPath`, `RevolveSketcherSketch`, `AssignSketcherMatcap`) — the same recorder pattern as `SolidArcProductionEquipment`. |
| Save | `[ModularComponent]` section written into the `.solidarc` container TOML header through a new optional section on `SolidArcContainerEncoder`; geometry, curves, and distance fields ride along as today. |
| Load | `SolidArcContainerDecoder` now surfaces the authoring header text; the modular loader reads `[ModularComponent]` back into an instance and rebuilds the document from it. |
| UI | Construct panel gains a **Modular Props** section: prop selector, generated controls (sliders / checkboxes / choice combos / colour edits, conditional controls appear only when their enclosing boolean is on), Build / Save `.solidarc` / Load `.solidarc`. |
| Proof | `SolidArcModularPropsValidation` exhibit (CPU only, no Vulkan): builds every prop at defaults and boolean flips, round-trips parameters through `.solidarc` files under `Content/SolidArc/ModularProps/`, and audits manifold soundness. |

## 3. Prop Library (16 props)

Architectural: `Stair`, `Ladder`, `Ramp`, `DoorUnit`, `WindowUnit`, `BarrierPanel`,
`PlatformDeck`, `Walkway`. Furniture: `Desk`, `Chair`, `Bench`, `ShelfUnit`, `Stool`.
Site props: `Crate`, `Barrel`, `LampPost`.

Stair parameters: `StepCount`, `StepWidth`, `TreadDepth`, `StepRise`, `TreadThickness`,
`SolidProfileEnabled`, `ClosedRiserEnabled`, `StringersEnabled` (→ `StringerThickness`,
`StringerDepth`), `RailingEnabled` (→ `RailingSides`, `RailHeight`, `RailTubeRadius`,
`BalusterSpacing`, `NewelPostSize`). Colour channels: `Tread`, `Stringer`, `Railing`.

## 4. Verification

- `SolidArcModularPropsValidation` registered with CTest; added to the SolidArc standalone
  workflow build + test lists.
- Syntax-check the new translation units locally; full Windows build runs through the existing
  standalone workflow (explicit dispatch by the user).
