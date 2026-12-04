/*============================================================================================================================================
                                                    SOLIDARCMODULARCOMPONENT.H
============================================================================================================================================*/
// 🧩 Parametric SolidArc modular component specification: typed controls, boolean-gated sub-controls, colour channels, and .solidarc I/O

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::GeometrySpace::Parametric
{
struct SolidArcCompileSettings;
}

namespace Frontier::Workspaces::Sketcher
{

struct SketcherDocument;

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class ModularControlKind : uint8_t
{
    Scalar  = 0u, // [-] - Continuous floating-point dimension with limits and unit suffix
    Integer = 1u, // [-] - Discrete whole-number count (e.g. step count, shelf count, post count)
    Toggle  = 2u, // [-] - Boolean switch that can reveal conditional dependent controls
    Choice  = 3u, // [-] - Named option selector indexed by NumericReading
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct ModularControlDefinition
{
    std::string              Key                 = {};                         // [-]   - Stable programmatic key ("StepLength", "RailingEnabled")
    std::string              Label               = {};                         // [-]   - Human-readable inspector label ("Step Length")
    std::string              Group               = "Dimensions";               // [-]   - Inspector section heading ("Steps", "Structure", "Railing")
    std::string              UnitLabel           = {};                         // [-]   - Unit suffix ("m", "deg", "")
    ModularControlKind       Kind                = ModularControlKind::Scalar; // [-]   - Control widget type
    double                   NumericReading      = 0.0;                        // [var] - Current scalar, integer, or choice index
    bool                     ToggleEnabled       = false;                      // [-]   - Current boolean switch condition
    double                   LowLimit            = 0.0;                        // [var] - Lower clamp bound
    double                   HighLimit           = 1.0;                        // [var] - Upper clamp bound
    double                   StepIncrement       = 0.01;                       // [var] - Drag / stepper increment
    std::vector<std::string> ChoiceLabels        = {};                         // [-]   - Option labels when Kind == Choice
    std::string              GateToggleKey       = {};                         // [-]   - Optional Toggle key whose condition reveals this control
    bool                     GateExpectedEnabled = true;                       // [-]   - Required ToggleEnabled condition to reveal this control
    std::vector<std::string> GatedBodyCaptions   = {};                         // [-]   - Optional body caption prefixes hidden when Toggle == false
};

struct ModularColourChannel
{
    std::string              Key                  = {};                           // [-]   - Channel key ("TreadColour", "RailingColour")
    std::string              Label                = {};                           // [-]   - Human-readable caption ("Step Treads")
    std::array<double, 3>    Rgb                  = { 0.60, 0.63, 0.68 };         // [0-1] - Display-referred sRGB colour
    double                   Roughness            = 0.35;                         // [0-1] - Surface roughness
    double                   Metallic             = 0.0;                          // [0-1] - Metallic response (0 dielectric, 1 metal)
    SketcherSurfaceFinish    Finish               = SketcherSurfaceFinish::Paint; // [-]   - Analytic matcap surface finish
    std::vector<std::string> BoundBodyKeys        = {};                           // [-]   - Explicit body keys assigned to this channel
    std::vector<std::string> BoundCaptionPrefixes = {};                           // [-]   - Body caption prefixes assigned to this channel
};

struct ModularComponentDefinition
{
    bool                                  ActiveCondition     = false; // [-] - True when saved/authored as a modular component
    std::string                           ComponentIdentifier = {};    // [-] - Registered builder key or "CustomModularComponent"
    std::string                           DisplayTitle        = {};    // [-] - Human-readable component title ("Modular Staircase")
    std::string                           CategoryLabel       = {};    // [-] - Grouping category ("Architectural", "StudioProp", "GarageProp", "Custom")
    std::vector<ModularControlDefinition> Controls            = {};    // [-] - Ordered parametric controls with conditional boolean gates
    std::vector<ModularColourChannel>     ColourChannels      = {};    // [-] - Named editable colour channels bound to bodies
};

struct ModularComponentRegistryEntry
{
    std::string Identifier    = {}; // [-] - Programmatic builder identifier
    std::string DisplayTitle  = {}; // [-] - Human-readable preset title
    std::string CategoryLabel = {}; // [-] - Category ("Architectural", "StudioProp", "GarageProp")
};

using ModularBuilderFunction = std::function<bool(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)>;

using ModularDefaultFactoryFunction = std::function<ModularComponentDefinition()>;

//------------------------------------------------------------------------------------------------------------------------
//                                                   PUBLIC FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] const char*        ModularControlKindLabel(ModularControlKind Kind) noexcept;
[[nodiscard]] ModularControlKind ParseModularControlKindLabel(const std::string& Label) noexcept;
[[nodiscard]] std::string        ModularColourMatcapName(std::string_view ChannelKey);

// Recursive conditional visibility check: follows GateToggleKey chain up to root controls
[[nodiscard]] bool QueryModularControlVisible(
    const ModularComponentDefinition& Definition,
    const ModularControlDefinition&   Control) noexcept;

[[nodiscard]] double QueryModularScalar(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    double                            Fallback = 0.0) noexcept;

[[nodiscard]] int QueryModularInteger(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    int                               Fallback = 0) noexcept;

[[nodiscard]] bool QueryModularToggle(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    bool                              Fallback = false) noexcept;

[[nodiscard]] int QueryModularChoice(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    int                               Fallback = 0) noexcept;

bool AssignModularScalar(ModularComponentDefinition& Definition, std::string_view Key, double NumericReading) noexcept;
bool AssignModularInteger(ModularComponentDefinition& Definition, std::string_view Key, int IntegerReading) noexcept;
bool AssignModularToggle(ModularComponentDefinition& Definition, std::string_view Key, bool ToggleEnabled) noexcept;
bool AssignModularChoice(ModularComponentDefinition& Definition, std::string_view Key, int ChoiceIndex) noexcept;

bool AssignModularColourChannel(
    SketcherDocument&            Document,
    std::string_view             ChannelKey,
    const std::array<double, 3>& Rgb,
    double                       Roughness,
    double                       Metallic,
    SketcherSurfaceFinish        Finish);

// Synchronize ModularComponent.ColourChannels into Document.Appearance (ColourChannels + BodyMatcaps)
void SyncModularColourChannelsToAppearance(SketcherDocument& Document);

// Default architectural modular definitions
[[nodiscard]] ModularComponentDefinition ConstructDefaultModularStaircaseDefinition();
[[nodiscard]] ModularComponentDefinition ConstructDefaultModularSafetyRailingDefinition();
[[nodiscard]] ModularComponentDefinition ConstructDefaultModularShelvingRackDefinition();

// Register additional parametric builders (e.g. SolidArcPropLibrary props)
void RegisterModularComponentBuilder(
    const ModularComponentRegistryEntry& Entry,
    ModularDefaultFactoryFunction        DefaultFactory,
    ModularBuilderFunction               Builder);

[[nodiscard]] std::vector<ModularComponentRegistryEntry> QueryRegisteredModularComponents();

[[nodiscard]] bool ConstructModularComponentByIdentifier(
    std::string_view  Identifier,
    SketcherDocument& OutDocument,
    std::string&      OutDiagnostic);

// Construct a fresh manifold B-rep SketcherDocument from a ModularComponentDefinition
[[nodiscard]] bool ConstructModularComponentDocument(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic);

// Rebuild an existing SketcherDocument in place after editing controls or colour channels
[[nodiscard]] bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic);

// Promote any user-authored SolidArc document into a saveable modular component (.solidarc)
void PromoteDocumentToModularComponent(
    SketcherDocument& Document,
    std::string_view  DisplayTitle  = {},
    std::string_view  CategoryLabel = "Custom");

// Unified .solidarc container save & load preserving ModularComponent controls, boolean gates, colour channels, and B-rep geometry
[[nodiscard]] bool SaveModularComponentDocument(
    const SketcherDocument&                                   Document,
    const std::filesystem::path&                              TargetPath,
    const GeometrySpace::Parametric::SolidArcCompileSettings& CompileSettings,
    std::string&                                              OutDiagnostic);

[[nodiscard]] bool LoadModularComponentDocument(
    const std::filesystem::path& SourcePath,
    SketcherDocument&            OutDocument,
    std::string&                 OutDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
