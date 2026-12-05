/*============================================================================================================================================
                                                    SOLIDARCMODULARPROPS.H
============================================================================================================================================*/

// 🧩 Procedural prop library for SolidArc: parameterised modular components (stair, ladder, ramp, door unit, …)
//    whose readings, boolean-gated controls, and colour channels save inside the .solidarc container header.

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                    INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <map>
#include <optional>
#include <span>
#include <string>
#include <string_view>

namespace Frontier::Workspaces::Sketcher
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class ModularPropOrdinal : uint8_t
{
    Stair         = 0u,   // [-] - Straight flight: treads, optional risers, stringers, railing with balusters
    Ladder        = 1u,   // [-] - Vertical ladder: side rails, round rungs, optional wall brackets
    Ramp          = 2u,   // [-] - Sloped slab with optional kerbs and top landing
    DoorUnit      = 3u,   // [-] - Frame, threshold, leaf with panels and handle
    WindowUnit    = 4u,   // [-] - Frame, sill, glazing, muntin bars
    BarrierPanel  = 5u,   // [-] - Post, rail, and picket panel run
    PlatformDeck  = 6u,   // [-] - Raised deck slab or boards on legs
    Walkway       = 7u,   // [-] - Elevated deck span on support pairs, optional railing
    Desk          = 8u,   // [-] - Table top on legs with optional drawer bank and modesty panel
    Chair         = 9u,   // [-] - Seat, legs, slatted backrest, optional armrests
    Bench         = 10u,  // [-] - Slab-leg bench with optional backrest
    ShelfUnit     = 11u,  // [-] - Board shelf stack with optional back panel and plinth
    Stool         = 12u,  // [-] - Round or square seat on splayed-count legs with optional footring
    Crate         = 13u,  // [-] - Core box with slats, corner battens, and lid
    Barrel        = 14u,  // [-] - Revolved bulged stave body with hoops and lid
    LampPost      = 15u,  // [-] - Flared base, pole, curved-arm lantern head
    Count         = 16u,  // [-] - Total modular prop count
};

// 📝 Parameter reading category. Scalars carry metres, integers carry counts, choices carry an index.
enum class ModularParameterCategory : uint8_t
{
    Scalar  = 0u,         // [-] - Continuous magnitude (metres)
    Integer = 1u,         // [-] - Whole count (steps, shelves, hoops)
    Boolean = 2u,         // [-] - On/off feature switch; dependent parameters gate on it
    Choice  = 3u,         // [-] - Index into the descriptor choice list
};

//------------------------------------------------------------------------------------------------------------------------
//                                                      STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

// 📝 One driving parameter of a modular prop. A parameter whose EnclosingBooleanKey names a boolean that is
//    off is hidden in the UI and skipped by the builder; EnclosingChoiceKey/Index gate the same way on a choice.
struct ModularParameterDescriptor
{
    std::string_view          Key                 = {};   // [-] - Stable reading key ("StepCount", "RailingEnabled")
    std::string_view          Label               = {};   // [-] - UI caption ("Step count")
    std::string_view          Unit                = {};   // [-] - Unit suffix ("m", empty for counts)
    std::string_view          Group               = {};   // [-] - Inspector group ("Flight", "Railing")
    ModularParameterCategory  Category            = ModularParameterCategory::Scalar; // [-] - Reading category
    double                    Minimum             = 0.0;  // [len] - Scalar minimum / integer minimum
    double                    Maximum             = 0.0;  // [len] - Scalar maximum / integer maximum
    double                    DefaultScalar       = 0.0;  // [len] - Default scalar magnitude or integer count
    bool                      DefaultBoolean      = false;// [-]   - Default boolean reading
    int                       DefaultChoice       = 0;    // [-]   - Default choice index
    std::span<const std::string_view> Choices     = {};   // [-]   - Choice labels (Choice category only)
    std::string_view          EnclosingBooleanKey = {};   // [-]   - Boolean key gating visibility (empty: always shown)
    std::string_view          EnclosingChoiceKey  = {};   // [-]   - Choice key gating visibility (empty: ungated)
    int                       EnclosingChoice     = 0;    // [-]   - Choice index that reveals this parameter
};

// 📝 One colourable part family of a prop. The hex reading persists in the .solidarc header; the MatCap
//    name is the nearest built-in finish shown in the SolidArc viewport.
struct ModularColourChannelDescriptor
{
    std::string_view Key        = {};   // [-] - Stable channel key ("Tread", "Railing")
    std::string_view Label      = {};   // [-] - UI caption ("Tread")
    std::string_view DefaultHex = {};   // [-] - Default "#RRGGBB" reading
    std::string_view MatcapName = {};   // [-] - Built-in MatCap finish name for the viewport
};

struct ModularPropDescriptor
{
    ModularPropOrdinal                     Ordinal          = ModularPropOrdinal::Stair; // [-] - Prop selector
    std::string_view                       Identifier       = {};   // [-] - PascalCase stem ("Stair")
    std::string_view                       Caption          = {};   // [-] - UI caption ("Staircase")
    std::string_view                       Category         = {};   // [-] - Library group ("Architectural")
    std::string_view                       Summary          = {};   // [-] - One-line engineering summary
    std::string_view                       ContainerFilename = {};  // [-] - Target .solidarc filename
    double                                 OrbitYawRadians  = 0.0;  // [rad] - Preferred hero inspection azimuth
    double                                 OrbitPitchRadians = 0.0; // [rad] - Preferred hero inspection elevation
    std::span<const ModularParameterDescriptor>      Parameters      = {}; // [-] - Driving parameter descriptors
    std::span<const ModularColourChannelDescriptor>  ColourChannels  = {}; // [-] - Colour channel descriptors
};

// 📝 One configured modular component: every reading of one prop, ready to build and to save.
struct ModularPropInstance
{
    ModularPropOrdinal                Ordinal   = ModularPropOrdinal::Stair; // [-] - Prop selector
    std::string                       Name      = {};   // [-] - Instance caption ("Hall Stair")
    std::map<std::string, double>     Scalars   = {};   // [len] - Scalar readings by parameter key
    std::map<std::string, int>        Integers  = {};   // [-]   - Integer readings by parameter key
    std::map<std::string, bool>       Booleans  = {};   // [-]   - Boolean readings by parameter key
    std::map<std::string, int>        Choices   = {};   // [-]   - Choice readings by parameter key
    std::map<std::string, std::string> Colours  = {};   // [-]   - "#RRGGBB" readings by channel key
};

// 📝 Construct panel session: the prop being edited, its path field, and the last outcome line.
struct SketcherModularPropsSession
{
    ModularPropOrdinal        ActiveOrdinal       = ModularPropOrdinal::Stair; // [-] - Selected prop tile
    ModularPropInstance       Instance            = {};   // [-] - Readings under edit
    bool                      InstanceReadyCondition = false; // [-] - Instance matches ActiveOrdinal
    std::array<char, 64>      NameBuffer          = {};   // [-] - Instance name input buffer
    std::array<char, 260>     PathBuffer          = {};   // [-] - .solidarc save/load path buffer
    std::string               Feedback            = {};   // [-] - Last build/save/load outcome
};

//------------------------------------------------------------------------------------------------------------------------
//                                              PUBLIC DECLARATIONS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)>&
QueryModularPropDescriptors() noexcept;

[[nodiscard]] const ModularPropDescriptor&
RetrieveModularPropDescriptor(ModularPropOrdinal Ordinal) noexcept;

[[nodiscard]] std::optional<ModularPropOrdinal>
ResolveModularPropOrdinal(std::string_view Identifier) noexcept;

// Default readings of one prop (every parameter and colour channel at its descriptor default).
[[nodiscard]] ModularPropInstance
ConstructDefaultModularPropInstance(ModularPropOrdinal Ordinal);

// Fills missing readings with defaults, clamps every reading to its descriptor range, normalises colour
// hex to "#RRGGBB", and drops unknown keys. False only when the ordinal or a colour reading is unusable.
[[nodiscard]] bool
ValidateModularPropInstance(ModularPropInstance& Instance, std::string& OutDiagnostic);

[[nodiscard]] double
QueryModularScalar(const ModularPropInstance& Instance, std::string_view Key);

[[nodiscard]] int
QueryModularInteger(const ModularPropInstance& Instance, std::string_view Key);

[[nodiscard]] bool
QueryModularBoolean(const ModularPropInstance& Instance, std::string_view Key);

[[nodiscard]] int
QueryModularChoice(const ModularPropInstance& Instance, std::string_view Key);

[[nodiscard]] std::string
QueryModularColour(const ModularPropInstance& Instance, std::string_view Key);

// Clamped assignment through the descriptor of the instance prop; unknown keys are refused silently.
void AssignModularScalar(ModularPropInstance& Instance, std::string_view Key, double Reading);
void AssignModularInteger(ModularPropInstance& Instance, std::string_view Key, int Reading);
void AssignModularBoolean(ModularPropInstance& Instance, std::string_view Key, bool Reading);
void AssignModularChoice(ModularPropInstance& Instance, std::string_view Key, int Reading);
void AssignModularColour(ModularPropInstance& Instance, std::string_view Key, const std::string& HexReading);

// True when the parameter's enclosing boolean is on (and its enclosing choice matches). Ungated: always true.
[[nodiscard]] bool
QueryModularParameterVisible(const ModularParameterDescriptor& Parameter, const ModularPropInstance& Instance);

// "#RRGGBB" ⇄ linear RGB triplet helpers for colour controls. Parse refuses malformed hex.
[[nodiscard]] bool
ParseModularColourHex(const std::string& HexReading, double OutRgb[3]) noexcept;

[[nodiscard]] std::string
EncodeModularColourHex(double Red, double Green, double Blue);

// The [ModularComponent] TOML section carrying every reading of the instance (deterministic key order).
[[nodiscard]] std::string
EncodeModularComponentToml(const ModularPropInstance& Instance);

// Inverse of EncodeModularComponentToml. The text may be a whole container header; the section is located inside it.
[[nodiscard]] bool
DecodeModularComponentToml(const std::string& TomlText, ModularPropInstance& OutInstance, std::string& OutDiagnostic);

// Procedural build: validates a copy of the instance and authors the prop into a fresh Sketcher document.
// Bodies are captioned per part ("Tread 01", "Handrail Left", …) and finished with their channel MatCap.
[[nodiscard]] SketcherDocument
ConstructModularPropDocument(const ModularPropInstance& Instance, std::string& OutFailureDiagnostic);

// Saves the document as a .solidarc container with the instance readings embedded in the Tier 1 header.
[[nodiscard]] bool
SaveModularPropDocument(const SketcherDocument& Document, const ModularPropInstance& Instance,
                        const std::filesystem::path& TargetPath, std::string& OutDiagnostic);

// Reads the [ModularComponent] section back out of a .solidarc container into an instance.
[[nodiscard]] bool
LoadModularPropInstanceFromSolidArc(const std::filesystem::path& SourcePath, ModularPropInstance& OutInstance,
                                    std::string& OutDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
