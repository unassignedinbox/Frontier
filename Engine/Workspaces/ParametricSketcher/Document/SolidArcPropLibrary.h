/*============================================================================================================================================
                                                       SOLIDARCPROPLIBRARY.H
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep CAD authoring suite for all studio, stage, workshop, and racing pit garage props

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"

#include <array>
#include <cstdint>
#include <string_view>

namespace Frontier::Workspaces::Sketcher
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class SolidArcPropOrdinal : uint8_t
{
    TetheringWorkstation = 0u,  // [-] - Hairpin studio desk, angled calibration laptop, tether screen, flight cases, coiled cable
    FlightCaseCluster    = 1u,  // [-] - Ribbed Pelican hard case, upright rolling gear trunk, chrome pull handle, floor cable
    StudioWindFan        = 2u,  // [-] - 4-leg pedestal cinema wind blower, trunnion yoke, shrouded drum, 5 blades, safety grille
    StudioCutterFlag     = 3u,  // [-] - Black studio Duvetyne cutter flag in chrome perimeter frame on 3-leg C-stand riser
    HydraulicCarLift     = 4u,  // [-] - 4-post motorsport hydraulic lift, chrome rams, safety-yellow runways, ramps, pump unit
    RollingToolChest     = 5u,  // [-] - Double-bank 10-drawer cherry-red rolling tool cabinet, top chest, socket rail, impact gun
    ServiceToolCart      = 6u,  // [-] - 2-shelf chrome service trolley, top red toolboxes, stacked racing slicks, oil jug
    MechanicsWorkbench   = 7u,  // [-] - Butcher-block bench, steel pegboard, overhead LED lamp, vise, wrenches, striped oil drum
    AirCompressorRig     = 8u,  // [-] - 80-gallon vertical tank compressor, motor head, coiled hose, twin-cylinder welding cart
    RacingTireRack       = 9u,  // [-] - 2-tier steel slick rack with 10 racing tires, low-profile floor jack, pair of jack stands
    DiagnosticCabinet    = 10u, // [-] - Rolling pit telemetry diagnostic cabinet with backlit display, 4 drawers, rubber casters
    SafetyCableRamp      = 11u, // [-] - Interlocking vulcanized rubber cable protector ramp with safety-yellow lid & air hose
    Count                = 12u, // [-] - Total count of parametric SolidArc studio and garage prop documents
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct SolidArcPropDescriptor
{
    SolidArcPropOrdinal Ordinal {};            // [-]   - Prop document selector
    std::string_view    Identifier {};         // [-]   - PascalCase document stem without extension
    std::string_view    ContainerFilename {};  // [-]   - Target .solidarc container filename
    std::string_view    CategoryLabel {};      // [-]   - Prop category ("StudioProp" / "GarageProp")
    std::string_view    EngineeringSummary {}; // [-]   - Concise CAD feature summary
    double              OrbitYawRadians {};    // [rad] - Preferred hero inspection azimuth
    double              OrbitPitchRadians {};  // [rad] - Preferred hero inspection elevation
};

//------------------------------------------------------------------------------------------------------------------------
//                                                   PUBLIC FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] const std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)>&
QuerySolidArcPropDescriptors() noexcept;

[[nodiscard]] const SolidArcPropDescriptor&
RetrieveSolidArcPropDescriptor(SolidArcPropOrdinal Ordinal) noexcept;

[[nodiscard]] ModularComponentDefinition
ConstructDefaultSolidArcPropDefinition(SolidArcPropOrdinal Ordinal);

[[nodiscard]] SketcherDocument
ConstructSolidArcPropDocument(SolidArcPropOrdinal Ordinal, std::string& OutFailureDiagnostic);

// Registers all 12 parametric props into SolidArcModularComponent so they are live-editable inside SolidArc UI
void RegisterSolidArcPropModularBuilders();

} // namespace Frontier::Workspaces::Sketcher
