/*============================================================================================================================================
                                                    SOLIDARCMODULARPROPS.CPP
============================================================================================================================================*/

// 🧩 Procedural prop library for SolidArc: parameterised modular components (stair, ladder, ramp, door unit, …)
//    whose readings, boolean-gated controls, and colour channels save inside the .solidarc container header

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularProps.h"

#include "Engine/Codecs/SolidArcContainerCodec.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <numbers>
#include <sstream>

#include <toml++/toml.hpp>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace Frontier::GeometrySpace::Parametric;

//------------------------------------------------------------------------------------------------------------------------
//                                                  PARAMETER DESCRIPTOR TABLES
//------------------------------------------------------------------------------------------------------------------------

constexpr std::array<std::string_view, 3> RailingSideChoices { "Left", "Right", "Both" };
constexpr std::array<std::string_view, 2> HandleSideChoices  { "Left", "Right" };
constexpr std::array<std::string_view, 2> SeatShapeChoices   { "Round", "Square" };

constexpr std::array<ModularParameterDescriptor, 15> StairParameters {{
    { .Key = "StepWidth",          .Label = "Step width",                    .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.4,  .Maximum = 3.0,  .DefaultScalar = 1.0 },
    { .Key = "TreadDepth",         .Label = "Tread depth (step length)",    .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.15, .Maximum = 0.5,  .DefaultScalar = 0.28 },
    { .Key = "StepRise",           .Label = "Step rise",                    .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.08, .Maximum = 0.30, .DefaultScalar = 0.18 },
    { .Key = "TreadThickness",     .Label = "Tread thickness",              .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.12, .DefaultScalar = 0.05 },
    { .Key = "StepCount",          .Label = "Step count",                   .Unit = "",  .Group = "Flight",
      .Category = ModularParameterCategory::Integer, .Minimum = 2,   .Maximum = 40,   .DefaultScalar = 12 },
    { .Key = "SolidProfileEnabled", .Label = "Solid stepped profile",       .Unit = "",  .Group = "Flight",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "ClosedRiserEnabled", .Label = "Closed risers",                .Unit = "",  .Group = "Flight",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "StringersEnabled",   .Label = "Stringers",                    .Unit = "",  .Group = "Flight",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "StringerThickness",  .Label = "Stringer thickness",           .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.12, .DefaultScalar = 0.04,
      .EnclosingBooleanKey = "StringersEnabled" },
    { .Key = "StringerDepth",      .Label = "Stringer depth",               .Unit = "m", .Group = "Flight",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.10, .Maximum = 0.50, .DefaultScalar = 0.25,
      .EnclosingBooleanKey = "StringersEnabled" },
    { .Key = "RailingEnabled",     .Label = "Railing",                      .Unit = "",  .Group = "Railing",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "RailingSides",       .Label = "Railing sides",                .Unit = "",  .Group = "Railing",
      .Category = ModularParameterCategory::Choice, .DefaultChoice = 2, .Choices = RailingSideChoices,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "RailHeight",         .Label = "Rail height above tread",      .Unit = "m", .Group = "Railing",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.4,  .Maximum = 1.3,  .DefaultScalar = 0.9,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "RailTubeRadius",     .Label = "Rail tube radius",             .Unit = "m", .Group = "Railing",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.012, .Maximum = 0.06, .DefaultScalar = 0.03,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "BalusterSpacing",    .Label = "Baluster spacing",             .Unit = "m", .Group = "Railing",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.08, .Maximum = 0.45, .DefaultScalar = 0.18,
      .EnclosingBooleanKey = "RailingEnabled" },
}};
// (NewelPostSize is appended to the stair table through StairParametersExtra below.)

constexpr std::array<ModularParameterDescriptor, 1> StairParametersExtra {{
    { .Key = "NewelPostSize",      .Label = "Newel post size",              .Unit = "m", .Group = "Railing",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.16, .DefaultScalar = 0.09,
      .EnclosingBooleanKey = "RailingEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> StairColours {{
    { .Key = "Tread",    .Label = "Tread",    .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Stringer", .Label = "Stringer", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
    { .Key = "Railing",  .Label = "Railing",  .DefaultHex = "#9AA2AD", .MatcapName = "BrushedSteel" },
}};

constexpr std::array<ModularParameterDescriptor, 8> LadderParameters {{
    { .Key = "LadderHeight",       .Label = "Ladder height",     .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 6.0,  .DefaultScalar = 2.6 },
    { .Key = "LadderWidth",        .Label = "Ladder width",      .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 1.2,  .DefaultScalar = 0.45 },
    { .Key = "RailSection",        .Label = "Rail section",      .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.08, .DefaultScalar = 0.045 },
    { .Key = "RungRadius",         .Label = "Rung radius",       .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.01, .Maximum = 0.04, .DefaultScalar = 0.02 },
    { .Key = "RungSpacing",        .Label = "Rung spacing",      .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.15, .Maximum = 0.40, .DefaultScalar = 0.28 },
    { .Key = "WallBracketsEnabled", .Label = "Wall brackets",    .Unit = "",  .Group = "Ladder",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "StandoffDepth",      .Label = "Bracket standoff",  .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.60, .DefaultScalar = 0.18,
      .EnclosingBooleanKey = "WallBracketsEnabled" },
    { .Key = "BracketThickness",   .Label = "Bracket thickness", .Unit = "m", .Group = "Ladder",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.06, .DefaultScalar = 0.03,
      .EnclosingBooleanKey = "WallBracketsEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> LadderColours {{
    { .Key = "Rails", .Label = "Rails", .DefaultHex = "#7A5C3E", .MatcapName = "Clay" },
    { .Key = "Rungs", .Label = "Rungs", .DefaultHex = "#9AA2AD", .MatcapName = "BrushedSteel" },
}};

constexpr std::array<ModularParameterDescriptor, 9> RampParameters {{
    { .Key = "RampLength",      .Label = "Ramp length (run)",  .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.8,  .Maximum = 6.0,  .DefaultScalar = 3.0 },
    { .Key = "RampWidth",       .Label = "Ramp width",         .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.5,  .Maximum = 3.0,  .DefaultScalar = 1.2 },
    { .Key = "RampRise",        .Label = "Ramp rise",          .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.1,  .Maximum = 1.5,  .DefaultScalar = 0.6 },
    { .Key = "RampThickness",   .Label = "Slab thickness",     .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.20, .DefaultScalar = 0.08 },
    { .Key = "KerbsEnabled",    .Label = "Side kerbs",         .Unit = "",  .Group = "Ramp",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "KerbHeight",      .Label = "Kerb height",        .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.30, .DefaultScalar = 0.12,
      .EnclosingBooleanKey = "KerbsEnabled" },
    { .Key = "KerbThickness",   .Label = "Kerb thickness",     .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.12, .DefaultScalar = 0.05,
      .EnclosingBooleanKey = "KerbsEnabled" },
    { .Key = "LandingEnabled",  .Label = "Top landing",        .Unit = "",  .Group = "Ramp",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "LandingDepth",    .Label = "Landing depth",      .Unit = "m", .Group = "Ramp",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 2.0,  .DefaultScalar = 0.8,
      .EnclosingBooleanKey = "LandingEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> RampColours {{
    { .Key = "Deck", .Label = "Deck", .DefaultHex = "#6E747C", .MatcapName = "Gunmetal" },
    { .Key = "Kerb", .Label = "Kerb", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
}};

constexpr std::array<ModularParameterDescriptor, 9> DoorUnitParameters {{
    { .Key = "OpeningWidth",     .Label = "Opening width",    .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.6,  .Maximum = 2.4,  .DefaultScalar = 0.9 },
    { .Key = "OpeningHeight",    .Label = "Opening height",   .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.8,  .Maximum = 2.6,  .DefaultScalar = 2.1 },
    { .Key = "FrameWidth",       .Label = "Frame width",      .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.20, .DefaultScalar = 0.09 },
    { .Key = "FrameDepth",       .Label = "Frame depth",      .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.30, .DefaultScalar = 0.12 },
    { .Key = "LeafEnabled",      .Label = "Door leaf",        .Unit = "",  .Group = "Door",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "LeafThickness",    .Label = "Leaf thickness",   .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.09, .DefaultScalar = 0.045,
      .EnclosingBooleanKey = "LeafEnabled" },
    { .Key = "HandleSide",       .Label = "Handle side",      .Unit = "",  .Group = "Door",
      .Category = ModularParameterCategory::Choice, .DefaultChoice = 1, .Choices = HandleSideChoices,
      .EnclosingBooleanKey = "LeafEnabled" },
    { .Key = "HandleHeight",     .Label = "Handle height",    .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.7,  .Maximum = 1.3,  .DefaultScalar = 1.0,
      .EnclosingBooleanKey = "LeafEnabled" },
    { .Key = "ThresholdEnabled", .Label = "Threshold",        .Unit = "",  .Group = "Door",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
}};
// (ThresholdHeight is appended to the door table through DoorUnitParametersExtra below.)

constexpr std::array<ModularParameterDescriptor, 1> DoorUnitParametersExtra {{
    { .Key = "ThresholdHeight",  .Label = "Threshold height", .Unit = "m", .Group = "Door",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.01, .Maximum = 0.12, .DefaultScalar = 0.03,
      .EnclosingBooleanKey = "ThresholdEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> DoorUnitColours {{
    { .Key = "Frame",     .Label = "Frame",     .DefaultHex = "#4A3826", .MatcapName = "Clay" },
    { .Key = "Leaf",      .Label = "Leaf",      .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Threshold", .Label = "Threshold", .DefaultHex = "#9AA2AD", .MatcapName = "BrushedSteel" },
}};

constexpr std::array<ModularParameterDescriptor, 11> WindowUnitParameters {{
    { .Key = "OpeningWidth",    .Label = "Opening width",    .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.5,  .Maximum = 3.0,  .DefaultScalar = 1.2 },
    { .Key = "OpeningHeight",   .Label = "Opening height",   .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.5,  .Maximum = 2.4,  .DefaultScalar = 1.2 },
    { .Key = "FrameWidth",      .Label = "Frame width",      .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.16, .DefaultScalar = 0.08 },
    { .Key = "FrameDepth",      .Label = "Frame depth",      .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.24, .DefaultScalar = 0.10 },
    { .Key = "SillEnabled",     .Label = "Sill",             .Unit = "",  .Group = "Window",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "SillDepth",       .Label = "Sill depth",       .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.06, .Maximum = 0.30, .DefaultScalar = 0.16,
      .EnclosingBooleanKey = "SillEnabled" },
    { .Key = "SillThickness",   .Label = "Sill thickness",   .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.08, .DefaultScalar = 0.04,
      .EnclosingBooleanKey = "SillEnabled" },
    { .Key = "GlazingEnabled",  .Label = "Glazing",          .Unit = "",  .Group = "Window",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "GlassThickness",  .Label = "Glass thickness",  .Unit = "m", .Group = "Window",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.004, .Maximum = 0.03, .DefaultScalar = 0.01,
      .EnclosingBooleanKey = "GlazingEnabled" },
    { .Key = "MuntinsEnabled",  .Label = "Muntin bars",      .Unit = "",  .Group = "Window",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "MuntinColumns",   .Label = "Muntin columns",   .Unit = "",  .Group = "Window",
      .Category = ModularParameterCategory::Integer, .Minimum = 1, .Maximum = 4, .DefaultScalar = 2,
      .EnclosingBooleanKey = "MuntinsEnabled" },
}};
// (MuntinRows is appended to the window table through WindowUnitParametersExtra below.)

constexpr std::array<ModularParameterDescriptor, 1> WindowUnitParametersExtra {{
    { .Key = "MuntinRows",      .Label = "Muntin rows",      .Unit = "",  .Group = "Window",
      .Category = ModularParameterCategory::Integer, .Minimum = 1, .Maximum = 4, .DefaultScalar = 2,
      .EnclosingBooleanKey = "MuntinsEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> WindowUnitColours {{
    { .Key = "Frame",   .Label = "Frame",   .DefaultHex = "#E8E6DF", .MatcapName = "Ceramic" },
    { .Key = "Glazing", .Label = "Glazing", .DefaultHex = "#BFD9E8", .MatcapName = "Ceramic" },
    { .Key = "Sill",    .Label = "Sill",    .DefaultHex = "#D8D5CC", .MatcapName = "Ceramic" },
}};

constexpr std::array<ModularParameterDescriptor, 9> BarrierPanelParameters {{
    { .Key = "PanelLength",    .Label = "Panel length",    .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 6.0,  .DefaultScalar = 3.0 },
    { .Key = "PanelHeight",    .Label = "Panel height",    .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.6,  .Maximum = 2.2,  .DefaultScalar = 1.1 },
    { .Key = "PostSize",       .Label = "Post size",       .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.16, .DefaultScalar = 0.09 },
    { .Key = "RailCount",      .Label = "Rail count",      .Unit = "",  .Group = "Barrier",
      .Category = ModularParameterCategory::Integer, .Minimum = 1, .Maximum = 4, .DefaultScalar = 2 },
    { .Key = "BoardHeight",    .Label = "Rail board height", .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.06, .Maximum = 0.20, .DefaultScalar = 0.12 },
    { .Key = "RailThickness",  .Label = "Rail thickness",  .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.06, .DefaultScalar = 0.03 },
    { .Key = "PicketsEnabled", .Label = "Pickets",         .Unit = "",  .Group = "Barrier",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "PicketWidth",    .Label = "Picket width",    .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.16, .DefaultScalar = 0.09,
      .EnclosingBooleanKey = "PicketsEnabled" },
    { .Key = "PicketGap",      .Label = "Picket gap",      .Unit = "m", .Group = "Barrier",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.01, .Maximum = 0.12, .DefaultScalar = 0.04,
      .EnclosingBooleanKey = "PicketsEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> BarrierPanelColours {{
    { .Key = "Timber", .Label = "Timber", .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Posts",  .Label = "Posts",  .DefaultHex = "#5A4632", .MatcapName = "Clay" },
}};

constexpr std::array<ModularParameterDescriptor, 10> PlatformDeckParameters {{
    { .Key = "DeckWidth",         .Label = "Deck width",        .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 8.0,  .DefaultScalar = 3.0 },
    { .Key = "DeckDepth",         .Label = "Deck depth",        .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 8.0,  .DefaultScalar = 2.0 },
    { .Key = "DeckHeight",        .Label = "Deck height",       .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.15, .Maximum = 2.0,  .DefaultScalar = 0.5 },
    { .Key = "DeckThickness",     .Label = "Deck thickness",    .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.15, .DefaultScalar = 0.06 },
    { .Key = "DeckBoardsEnabled", .Label = "Separate boards",   .Unit = "",  .Group = "Deck",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "PlankWidth",        .Label = "Plank width",       .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.08, .Maximum = 0.30, .DefaultScalar = 0.14,
      .EnclosingBooleanKey = "DeckBoardsEnabled" },
    { .Key = "LegsEnabled",       .Label = "Legs",              .Unit = "",  .Group = "Deck",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "LegSize",           .Label = "Leg size",          .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.18, .DefaultScalar = 0.09,
      .EnclosingBooleanKey = "LegsEnabled" },
    { .Key = "LegInset",          .Label = "Leg inset",         .Unit = "m", .Group = "Deck",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.60, .DefaultScalar = 0.20,
      .EnclosingBooleanKey = "LegsEnabled" },
    { .Key = "SkirtEnabled",      .Label = "Edge skirt",        .Unit = "",  .Group = "Deck",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> PlatformDeckColours {{
    { .Key = "Deck", .Label = "Deck", .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Legs", .Label = "Legs", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
}};

constexpr std::array<ModularParameterDescriptor, 12> WalkwayParameters {{
    { .Key = "SpanLength",        .Label = "Span length",       .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 2.0,  .Maximum = 12.0, .DefaultScalar = 6.0 },
    { .Key = "WalkwayWidth",      .Label = "Walkway width",     .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.8,  .Maximum = 3.0,  .DefaultScalar = 1.4 },
    { .Key = "DeckHeight",        .Label = "Deck height",       .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 3.0,  .DefaultScalar = 1.2 },
    { .Key = "DeckThickness",     .Label = "Deck thickness",    .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.15, .DefaultScalar = 0.08 },
    { .Key = "SupportsEnabled",   .Label = "Support pairs",     .Unit = "",  .Group = "Walkway",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "SupportSpacing",    .Label = "Support spacing",   .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 4.0,  .DefaultScalar = 2.0,
      .EnclosingBooleanKey = "SupportsEnabled" },
    { .Key = "SupportSize",       .Label = "Support size",      .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.06, .Maximum = 0.20, .DefaultScalar = 0.12,
      .EnclosingBooleanKey = "SupportsEnabled" },
    { .Key = "RailingEnabled",    .Label = "Railing",           .Unit = "",  .Group = "Walkway",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "RailingSides",      .Label = "Railing sides",     .Unit = "",  .Group = "Walkway",
      .Category = ModularParameterCategory::Choice, .DefaultChoice = 2, .Choices = RailingSideChoices,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "RailHeight",        .Label = "Rail height",       .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.4,  .Maximum = 1.3,  .DefaultScalar = 0.9,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "RailTubeRadius",    .Label = "Rail tube radius",  .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.012, .Maximum = 0.05, .DefaultScalar = 0.028,
      .EnclosingBooleanKey = "RailingEnabled" },
    { .Key = "BalusterSpacing",   .Label = "Baluster spacing",  .Unit = "m", .Group = "Walkway",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.08, .Maximum = 0.40, .DefaultScalar = 0.20,
      .EnclosingBooleanKey = "RailingEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> WalkwayColours {{
    { .Key = "Deck",     .Label = "Deck",     .DefaultHex = "#6E747C", .MatcapName = "Gunmetal" },
    { .Key = "Supports", .Label = "Supports", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
    { .Key = "Railing",  .Label = "Railing",  .DefaultHex = "#9AA2AD", .MatcapName = "BrushedSteel" },
}};

constexpr std::array<ModularParameterDescriptor, 10> DeskParameters {{
    { .Key = "TopWidth",            .Label = "Top width",        .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.9,  .Maximum = 2.4,  .DefaultScalar = 1.5 },
    { .Key = "TopDepth",            .Label = "Top depth",        .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.5,  .Maximum = 1.1,  .DefaultScalar = 0.75 },
    { .Key = "TopThickness",        .Label = "Top thickness",    .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.08, .DefaultScalar = 0.04 },
    { .Key = "DeskHeight",          .Label = "Desk height",      .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.65, .Maximum = 0.85, .DefaultScalar = 0.75 },
    { .Key = "LegSize",             .Label = "Leg size",         .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.12, .DefaultScalar = 0.06 },
    { .Key = "DrawersEnabled",      .Label = "Drawer bank",      .Unit = "",  .Group = "Desk",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "DrawerCount",         .Label = "Drawer count",     .Unit = "",  .Group = "Desk",
      .Category = ModularParameterCategory::Integer, .Minimum = 1, .Maximum = 4, .DefaultScalar = 2,
      .EnclosingBooleanKey = "DrawersEnabled" },
    { .Key = "DrawerFrontThickness", .Label = "Drawer front thickness", .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.05, .DefaultScalar = 0.025,
      .EnclosingBooleanKey = "DrawersEnabled" },
    { .Key = "ModestyPanelEnabled", .Label = "Modesty panel",    .Unit = "",  .Group = "Desk",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "PanelThickness",      .Label = "Panel thickness",  .Unit = "m", .Group = "Desk",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.05, .DefaultScalar = 0.025,
      .EnclosingBooleanKey = "ModestyPanelEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> DeskColours {{
    { .Key = "Top",     .Label = "Top",     .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Legs",    .Label = "Legs",    .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
    { .Key = "Drawers", .Label = "Drawers", .DefaultHex = "#7A5C3E", .MatcapName = "Clay" },
}};

constexpr std::array<ModularParameterDescriptor, 10> ChairParameters {{
    { .Key = "SeatWidth",       .Label = "Seat width",     .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.35, .Maximum = 0.70, .DefaultScalar = 0.46 },
    { .Key = "SeatDepth",       .Label = "Seat depth",     .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.35, .Maximum = 0.65, .DefaultScalar = 0.44 },
    { .Key = "SeatHeight",      .Label = "Seat height",    .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.35, .Maximum = 0.55, .DefaultScalar = 0.45 },
    { .Key = "SeatThickness",   .Label = "Seat thickness", .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.07, .DefaultScalar = 0.035 },
    { .Key = "LegSize",         .Label = "Leg size",       .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.025, .Maximum = 0.07, .DefaultScalar = 0.04 },
    { .Key = "BackrestEnabled", .Label = "Backrest",       .Unit = "",  .Group = "Chair",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "BackHeight",      .Label = "Back height",    .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.30, .Maximum = 0.70, .DefaultScalar = 0.45,
      .EnclosingBooleanKey = "BackrestEnabled" },
    { .Key = "BackSlatCount",   .Label = "Back slat count", .Unit = "", .Group = "Chair",
      .Category = ModularParameterCategory::Integer, .Minimum = 1, .Maximum = 5, .DefaultScalar = 3,
      .EnclosingBooleanKey = "BackrestEnabled" },
    { .Key = "ArmrestsEnabled", .Label = "Armrests",       .Unit = "",  .Group = "Chair",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "ArmHeight",       .Label = "Arm height above seat", .Unit = "m", .Group = "Chair",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.15, .Maximum = 0.35, .DefaultScalar = 0.22,
      .EnclosingBooleanKey = "ArmrestsEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> ChairColours {{
    { .Key = "Seat",  .Label = "Seat",  .DefaultHex = "#7A5C3E", .MatcapName = "Clay" },
    { .Key = "Frame", .Label = "Frame", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
}};

constexpr std::array<ModularParameterDescriptor, 7> BenchParameters {{
    { .Key = "BenchLength",       .Label = "Bench length",    .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 3.0,  .DefaultScalar = 1.8 },
    { .Key = "SeatDepth",         .Label = "Seat depth",      .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 0.6,  .DefaultScalar = 0.42 },
    { .Key = "SeatHeight",        .Label = "Seat height",     .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.35, .Maximum = 0.55, .DefaultScalar = 0.45 },
    { .Key = "SeatThickness",     .Label = "Seat thickness",  .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.08, .DefaultScalar = 0.05 },
    { .Key = "LegSlabThickness",  .Label = "Leg slab thickness", .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.10, .DefaultScalar = 0.05 },
    { .Key = "BackrestEnabled",   .Label = "Backrest",        .Unit = "",  .Group = "Bench",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "BackHeight",        .Label = "Back height",     .Unit = "m", .Group = "Bench",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.25, .Maximum = 0.60, .DefaultScalar = 0.40,
      .EnclosingBooleanKey = "BackrestEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> BenchColours {{
    { .Key = "Seat", .Label = "Seat", .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Legs", .Label = "Legs", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
}};

constexpr std::array<ModularParameterDescriptor, 9> ShelfUnitParameters {{
    { .Key = "ShelfWidth",      .Label = "Shelf width",     .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.6,  .Maximum = 2.4,  .DefaultScalar = 1.1 },
    { .Key = "ShelfHeight",     .Label = "Shelf height",    .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 1.0,  .Maximum = 2.4,  .DefaultScalar = 1.8 },
    { .Key = "ShelfDepth",      .Label = "Shelf depth",     .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.22, .Maximum = 0.50, .DefaultScalar = 0.32 },
    { .Key = "BoardThickness",  .Label = "Board thickness", .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.05, .DefaultScalar = 0.028 },
    { .Key = "ShelfCount",      .Label = "Shelf count",     .Unit = "",  .Group = "Shelf",
      .Category = ModularParameterCategory::Integer, .Minimum = 2, .Maximum = 8, .DefaultScalar = 5 },
    { .Key = "BackPanelEnabled", .Label = "Back panel",     .Unit = "",  .Group = "Shelf",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "BackThickness",   .Label = "Back thickness",  .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.008, .Maximum = 0.03, .DefaultScalar = 0.015,
      .EnclosingBooleanKey = "BackPanelEnabled" },
    { .Key = "PlinthEnabled",   .Label = "Plinth",          .Unit = "",  .Group = "Shelf",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "PlinthHeight",    .Label = "Plinth height",   .Unit = "m", .Group = "Shelf",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.04, .Maximum = 0.15, .DefaultScalar = 0.08,
      .EnclosingBooleanKey = "PlinthEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> ShelfUnitColours {{
    { .Key = "Boards", .Label = "Boards", .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Back",   .Label = "Back",   .DefaultHex = "#6E5236", .MatcapName = "Clay" },
}};

constexpr std::array<ModularParameterDescriptor, 9> StoolParameters {{
    { .Key = "SeatShape",       .Label = "Seat shape",        .Unit = "",  .Group = "Stool",
      .Category = ModularParameterCategory::Choice, .DefaultChoice = 0, .Choices = SeatShapeChoices },
    { .Key = "SeatRadius",      .Label = "Seat radius",       .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.14, .Maximum = 0.30, .DefaultScalar = 0.20,
      .EnclosingChoiceKey = "SeatShape", .EnclosingChoice = 0 },
    { .Key = "SeatWidth",       .Label = "Seat width",        .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.28, .Maximum = 0.60, .DefaultScalar = 0.40,
      .EnclosingChoiceKey = "SeatShape", .EnclosingChoice = 1 },
    { .Key = "SeatHeight",      .Label = "Seat height",       .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.40, .Maximum = 0.75, .DefaultScalar = 0.55 },
    { .Key = "SeatThickness",   .Label = "Seat thickness",    .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.025, .Maximum = 0.08, .DefaultScalar = 0.04 },
    { .Key = "LegCount",        .Label = "Leg count",         .Unit = "",  .Group = "Stool",
      .Category = ModularParameterCategory::Integer, .Minimum = 3, .Maximum = 4, .DefaultScalar = 4 },
    { .Key = "LegRadius",       .Label = "Leg radius",        .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.05, .DefaultScalar = 0.025 },
    { .Key = "FootringEnabled", .Label = "Footring",          .Unit = "",  .Group = "Stool",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = false },
    { .Key = "FootringHeight",  .Label = "Footring height",   .Unit = "m", .Group = "Stool",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.10, .Maximum = 0.35, .DefaultScalar = 0.20,
      .EnclosingBooleanKey = "FootringEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 2> StoolColours {{
    { .Key = "Seat", .Label = "Seat", .DefaultHex = "#8A6F4D", .MatcapName = "Clay" },
    { .Key = "Legs", .Label = "Legs", .DefaultHex = "#3C4148", .MatcapName = "Gunmetal" },
}};

constexpr std::array<ModularParameterDescriptor, 11> CrateParameters {{
    { .Key = "CrateWidth",           .Label = "Crate width",       .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 1.2,  .DefaultScalar = 0.60 },
    { .Key = "CrateDepth",           .Label = "Crate depth",       .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 1.2,  .DefaultScalar = 0.45 },
    { .Key = "CrateHeight",          .Label = "Crate height",      .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.25, .Maximum = 1.0,  .DefaultScalar = 0.45 },
    { .Key = "SlatsEnabled",         .Label = "Side slats",        .Unit = "",  .Group = "Crate",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "SlatCount",            .Label = "Slat count",        .Unit = "",  .Group = "Crate",
      .Category = ModularParameterCategory::Integer, .Minimum = 2, .Maximum = 6, .DefaultScalar = 3,
      .EnclosingBooleanKey = "SlatsEnabled" },
    { .Key = "SlatThickness",        .Label = "Slat thickness",    .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.015, .Maximum = 0.05, .DefaultScalar = 0.025,
      .EnclosingBooleanKey = "SlatsEnabled" },
    { .Key = "CornerBattensEnabled", .Label = "Corner battens",    .Unit = "",  .Group = "Crate",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "BattenSize",           .Label = "Batten size",       .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.03, .Maximum = 0.09, .DefaultScalar = 0.05,
      .EnclosingBooleanKey = "CornerBattensEnabled" },
    { .Key = "LidEnabled",           .Label = "Lid",               .Unit = "",  .Group = "Crate",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "LidThickness",         .Label = "Lid thickness",     .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.07, .DefaultScalar = 0.035,
      .EnclosingBooleanKey = "LidEnabled" },
    { .Key = "LidOverhang",          .Label = "Lid overhang",      .Unit = "m", .Group = "Crate",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.0,  .Maximum = 0.06, .DefaultScalar = 0.015,
      .EnclosingBooleanKey = "LidEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> CrateColours {{
    { .Key = "Body",    .Label = "Body",    .DefaultHex = "#9A7B52", .MatcapName = "Clay" },
    { .Key = "Battens", .Label = "Battens", .DefaultHex = "#6E5236", .MatcapName = "Clay" },
    { .Key = "Lid",     .Label = "Lid",     .DefaultHex = "#7A5C3E", .MatcapName = "Clay" },
}};

constexpr std::array<ModularParameterDescriptor, 8> BarrelParameters {{
    { .Key = "BarrelHeight",  .Label = "Barrel height",  .Unit = "m", .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.6,  .Maximum = 1.2,  .DefaultScalar = 0.90 },
    { .Key = "BarrelRadius",  .Label = "Barrel radius",  .Unit = "m", .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.22, .Maximum = 0.45, .DefaultScalar = 0.32 },
    { .Key = "BulgeAmount",   .Label = "Mid bulge",      .Unit = "",  .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.0,  .Maximum = 0.25, .DefaultScalar = 0.12 },
    { .Key = "HoopCount",     .Label = "Hoop count",     .Unit = "",  .Group = "Barrel",
      .Category = ModularParameterCategory::Integer, .Minimum = 2, .Maximum = 5, .DefaultScalar = 3 },
    { .Key = "HoopWidth",     .Label = "Hoop width",     .Unit = "m", .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.08, .DefaultScalar = 0.04 },
    { .Key = "LidEnabled",    .Label = "Lid",            .Unit = "",  .Group = "Barrel",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "LidThickness",  .Label = "Lid thickness",  .Unit = "m", .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.02, .Maximum = 0.06, .DefaultScalar = 0.03,
      .EnclosingBooleanKey = "LidEnabled" },
    { .Key = "BaseRadiusFactor", .Label = "Base radius factor", .Unit = "", .Group = "Barrel",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.7, .Maximum = 1.0, .DefaultScalar = 0.85 },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> BarrelColours {{
    { .Key = "Staves", .Label = "Staves", .DefaultHex = "#7A5C3E", .MatcapName = "Clay" },
    { .Key = "Hoops",  .Label = "Hoops",  .DefaultHex = "#2E3238", .MatcapName = "Gunmetal" },
    { .Key = "Lid",    .Label = "Lid",    .DefaultHex = "#6E5236", .MatcapName = "Clay" },
}};

constexpr std::array<ModularParameterDescriptor, 10> LampPostParameters {{
    { .Key = "PostHeight",   .Label = "Post height",   .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 2.0,  .Maximum = 5.0,  .DefaultScalar = 3.2 },
    { .Key = "PoleRadius",   .Label = "Pole radius",   .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.025, .Maximum = 0.07, .DefaultScalar = 0.045 },
    { .Key = "BaseRadius",   .Label = "Base radius",   .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.12, .Maximum = 0.35, .DefaultScalar = 0.22 },
    { .Key = "BaseHeight",   .Label = "Base height",   .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.3,  .Maximum = 0.9,  .DefaultScalar = 0.55 },
    { .Key = "ArmEnabled",   .Label = "Arm",           .Unit = "",  .Group = "Lamp post",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "ArmLength",    .Label = "Arm length",    .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.4,  .Maximum = 1.6,  .DefaultScalar = 0.9,
      .EnclosingBooleanKey = "ArmEnabled" },
    { .Key = "ArmRise",      .Label = "Arm rise",      .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.0,  .Maximum = 0.6,  .DefaultScalar = 0.25,
      .EnclosingBooleanKey = "ArmEnabled" },
    { .Key = "HeadEnabled",  .Label = "Lamp head",     .Unit = "",  .Group = "Lamp post",
      .Category = ModularParameterCategory::Boolean, .DefaultBoolean = true },
    { .Key = "HeadSize",     .Label = "Head size",     .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.14, .Maximum = 0.40, .DefaultScalar = 0.24,
      .EnclosingBooleanKey = "HeadEnabled" },
    { .Key = "HeadDrop",     .Label = "Head drop below arm", .Unit = "m", .Group = "Lamp post",
      .Category = ModularParameterCategory::Scalar, .Minimum = 0.05, .Maximum = 0.40, .DefaultScalar = 0.18,
      .EnclosingBooleanKey = "HeadEnabled" },
}};

constexpr std::array<ModularColourChannelDescriptor, 3> LampPostColours {{
    { .Key = "Post",      .Label = "Post",      .DefaultHex = "#2E3238", .MatcapName = "Gunmetal" },
    { .Key = "LampGlass", .Label = "Lamp glass", .DefaultHex = "#F5D98A", .MatcapName = "Ceramic" },
    { .Key = "Cap",       .Label = "Cap",       .DefaultHex = "#2E3238", .MatcapName = "Gunmetal" },
}};

//------------------------------------------------------------------------------------------------------------------------
//                                                  MERGED STAIR / DOOR / WINDOW TABLES
//------------------------------------------------------------------------------------------------------------------------

// 📝 The stair, door, and window tables carry one trailing parameter each so the enclosing-boolean
//    groups read in UI order; the merged spans below are the tables the descriptors actually publish.
[[nodiscard]] std::span<const ModularParameterDescriptor> MergeStairParameters() noexcept
{
    static constexpr std::array<ModularParameterDescriptor, 16> Merged {{
        StairParameters[0], StairParameters[1], StairParameters[2], StairParameters[3], StairParameters[4],
        StairParameters[5], StairParameters[6], StairParameters[7], StairParameters[8], StairParameters[9],
        StairParameters[10], StairParameters[11], StairParameters[12], StairParameters[13], StairParameters[14],
        StairParametersExtra[0],
    }};
    return Merged;
}

[[nodiscard]] std::span<const ModularParameterDescriptor> MergeDoorUnitParameters() noexcept
{
    static constexpr std::array<ModularParameterDescriptor, 10> Merged {{
        DoorUnitParameters[0], DoorUnitParameters[1], DoorUnitParameters[2], DoorUnitParameters[3],
        DoorUnitParameters[4], DoorUnitParameters[5], DoorUnitParameters[6], DoorUnitParameters[7],
        DoorUnitParameters[8], DoorUnitParametersExtra[0],
    }};
    return Merged;
}

[[nodiscard]] std::span<const ModularParameterDescriptor> MergeWindowUnitParameters() noexcept
{
    static constexpr std::array<ModularParameterDescriptor, 12> Merged {{
        WindowUnitParameters[0], WindowUnitParameters[1], WindowUnitParameters[2], WindowUnitParameters[3],
        WindowUnitParameters[4], WindowUnitParameters[5], WindowUnitParameters[6], WindowUnitParameters[7],
        WindowUnitParameters[8], WindowUnitParameters[9], WindowUnitParameters[10], WindowUnitParametersExtra[0],
    }};
    return Merged;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  PROP DESCRIPTOR TABLE
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)>&
QueryModularPropDescriptorsImpl() noexcept
{
    static const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)> Descriptors {{
        { ModularPropOrdinal::Stair, "Stair", "Staircase", "Architectural",
          "Straight flight of treads with stringers, optional closed risers, solid profile, and railing",
          "Stair.solidarc", -0.9, 0.35, MergeStairParameters(), StairColours },
        { ModularPropOrdinal::Ladder, "Ladder", "Ladder", "Architectural",
          "Vertical ladder with side rails, round rungs, and optional wall standoff brackets",
          "Ladder.solidarc", -0.9, 0.3, LadderParameters, LadderColours },
        { ModularPropOrdinal::Ramp, "Ramp", "Ramp", "Architectural",
          "Sloped access slab with optional side kerbs and top landing",
          "Ramp.solidarc", -0.9, 0.35, RampParameters, RampColours },
        { ModularPropOrdinal::DoorUnit, "DoorUnit", "Door Unit", "Architectural",
          "Frame with threshold, panelled leaf, and lever handle",
          "DoorUnit.solidarc", -0.9, 0.25, MergeDoorUnitParameters(), DoorUnitColours },
        { ModularPropOrdinal::WindowUnit, "WindowUnit", "Window Unit", "Architectural",
          "Frame with sill, glazing pane, and muntin bar grid",
          "WindowUnit.solidarc", -0.9, 0.25, MergeWindowUnitParameters(), WindowUnitColours },
        { ModularPropOrdinal::BarrierPanel, "BarrierPanel", "Barrier Panel", "Architectural",
          "Post and rail panel run with optional pickets",
          "BarrierPanel.solidarc", -0.9, 0.3, BarrierPanelParameters, BarrierPanelColours },
        { ModularPropOrdinal::PlatformDeck, "PlatformDeck", "Platform Deck", "Architectural",
          "Raised deck slab or individual boards on inset legs",
          "PlatformDeck.solidarc", -0.9, 0.4, PlatformDeckParameters, PlatformDeckColours },
        { ModularPropOrdinal::Walkway, "Walkway", "Walkway", "Architectural",
          "Elevated deck span on support pairs with optional railing",
          "Walkway.solidarc", -0.9, 0.35, WalkwayParameters, WalkwayColours },
        { ModularPropOrdinal::Desk, "Desk", "Desk", "Furniture",
          "Table top on four legs with optional drawer bank and modesty panel",
          "Desk.solidarc", -0.9, 0.4, DeskParameters, DeskColours },
        { ModularPropOrdinal::Chair, "Chair", "Chair", "Furniture",
          "Four-leg chair with slatted backrest and optional armrests",
          "Chair.solidarc", -0.9, 0.4, ChairParameters, ChairColours },
        { ModularPropOrdinal::Bench, "Bench", "Bench", "Furniture",
          "Slab-leg bench with optional backrest",
          "Bench.solidarc", -0.9, 0.35, BenchParameters, BenchColours },
        { ModularPropOrdinal::ShelfUnit, "ShelfUnit", "Shelf Unit", "Furniture",
          "Board shelf stack with optional back panel and plinth",
          "ShelfUnit.solidarc", -0.9, 0.3, ShelfUnitParameters, ShelfUnitColours },
        { ModularPropOrdinal::Stool, "Stool", "Stool", "Furniture",
          "Round or square seat on three or four legs with optional footring",
          "Stool.solidarc", -0.9, 0.45, StoolParameters, StoolColours },
        { ModularPropOrdinal::Crate, "Crate", "Crate", "Site",
          "Core box with proud slats, corner battens, and overhanging lid",
          "Crate.solidarc", -0.9, 0.4, CrateParameters, CrateColours },
        { ModularPropOrdinal::Barrel, "Barrel", "Barrel", "Site",
          "Revolved bulged stave body bound by hoops, with lid",
          "Barrel.solidarc", -0.9, 0.35, BarrelParameters, BarrelColours },
        { ModularPropOrdinal::LampPost, "LampPost", "Lamp Post", "Site",
          "Flared base and pole carrying a curved-arm lantern head",
          "LampPost.solidarc", -0.9, 0.3, LampPostParameters, LampPostColours },
    }};
    return Descriptors;
}

[[nodiscard]] const ModularParameterDescriptor*
FindParameterDescriptor(const ModularPropDescriptor& Descriptor, std::string_view Key) noexcept
{
    for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
    {
        if (Parameter.Key == Key)
        {
            return &Parameter;
        }
    }
    return nullptr;
}

[[nodiscard]] const ModularColourChannelDescriptor*
FindColourChannelDescriptor(const ModularPropDescriptor& Descriptor, std::string_view Key) noexcept
{
    for (const ModularColourChannelDescriptor& Channel : Descriptor.ColourChannels)
    {
        if (Channel.Key == Key)
        {
            return &Channel;
        }
    }
    return nullptr;
}

[[nodiscard]] std::string FormatScalarReading(double Reading)
{
    char Buffer[64] = {};
    std::snprintf(Buffer, sizeof(Buffer), "%.10g", Reading);
    return Buffer;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                  DESCRIPTOR QUERIES
//------------------------------------------------------------------------------------------------------------------------

const std::array<ModularPropDescriptor, static_cast<std::size_t>(ModularPropOrdinal::Count)>&
QueryModularPropDescriptors() noexcept
{
    return QueryModularPropDescriptorsImpl();
}

const ModularPropDescriptor& RetrieveModularPropDescriptor(ModularPropOrdinal Ordinal) noexcept
{
    const auto& Descriptors = QueryModularPropDescriptorsImpl();
    const std::size_t Index = std::min(
        static_cast<std::size_t>(Ordinal),
        static_cast<std::size_t>(ModularPropOrdinal::Count) - 1u);
    return Descriptors[Index];
}

std::optional<ModularPropOrdinal> ResolveModularPropOrdinal(std::string_view Identifier) noexcept
{
    for (const ModularPropDescriptor& Descriptor : QueryModularPropDescriptorsImpl())
    {
        if (Descriptor.Identifier == Identifier)
        {
            return Descriptor.Ordinal;
        }
    }
    return std::nullopt;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  INSTANCE READINGS
//------------------------------------------------------------------------------------------------------------------------

ModularPropInstance ConstructDefaultModularPropInstance(ModularPropOrdinal Ordinal)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Ordinal);
    ModularPropInstance Instance {};
    Instance.Ordinal = Descriptor.Ordinal;
    Instance.Name    = std::string(Descriptor.Caption);
    for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
    {
        const std::string Key(Parameter.Key);
        switch (Parameter.Category)
        {
            case ModularParameterCategory::Scalar:  Instance.Scalars[Key]  = Parameter.DefaultScalar;  break;
            case ModularParameterCategory::Integer: Instance.Integers[Key] = static_cast<int>(Parameter.DefaultScalar); break;
            case ModularParameterCategory::Boolean: Instance.Booleans[Key] = Parameter.DefaultBoolean; break;
            case ModularParameterCategory::Choice:  Instance.Choices[Key]  = Parameter.DefaultChoice;  break;
        }
    }
    for (const ModularColourChannelDescriptor& Channel : Descriptor.ColourChannels)
    {
        Instance.Colours[std::string(Channel.Key)] = std::string(Channel.DefaultHex);
    }
    return Instance;
}

double QueryModularScalar(const ModularPropInstance& Instance, std::string_view Key)
{
    const auto Found = Instance.Scalars.find(std::string(Key));
    return Found != Instance.Scalars.end() ? Found->second : 0.0;
}

int QueryModularInteger(const ModularPropInstance& Instance, std::string_view Key)
{
    const auto Found = Instance.Integers.find(std::string(Key));
    return Found != Instance.Integers.end() ? Found->second : 0;
}

bool QueryModularBoolean(const ModularPropInstance& Instance, std::string_view Key)
{
    const auto Found = Instance.Booleans.find(std::string(Key));
    return Found != Instance.Booleans.end() ? Found->second : false;
}

int QueryModularChoice(const ModularPropInstance& Instance, std::string_view Key)
{
    const auto Found = Instance.Choices.find(std::string(Key));
    return Found != Instance.Choices.end() ? Found->second : 0;
}

std::string QueryModularColour(const ModularPropInstance& Instance, std::string_view Key)
{
    const auto Found = Instance.Colours.find(std::string(Key));
    return Found != Instance.Colours.end() ? Found->second : std::string{};
}

void AssignModularScalar(ModularPropInstance& Instance, std::string_view Key, double Reading)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    const ModularParameterDescriptor* Parameter = FindParameterDescriptor(Descriptor, Key);
    if (Parameter == nullptr || Parameter->Category != ModularParameterCategory::Scalar)
    {
        return;
    }
    Instance.Scalars[std::string(Key)] = std::clamp(Reading, Parameter->Minimum, Parameter->Maximum);
}

void AssignModularInteger(ModularPropInstance& Instance, std::string_view Key, int Reading)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    const ModularParameterDescriptor* Parameter = FindParameterDescriptor(Descriptor, Key);
    if (Parameter == nullptr || Parameter->Category != ModularParameterCategory::Integer)
    {
        return;
    }
    const int Clamped = std::clamp(Reading, static_cast<int>(Parameter->Minimum), static_cast<int>(Parameter->Maximum));
    Instance.Integers[std::string(Key)] = Clamped;
}

void AssignModularBoolean(ModularPropInstance& Instance, std::string_view Key, bool Reading)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    const ModularParameterDescriptor* Parameter = FindParameterDescriptor(Descriptor, Key);
    if (Parameter == nullptr || Parameter->Category != ModularParameterCategory::Boolean)
    {
        return;
    }
    Instance.Booleans[std::string(Key)] = Reading;
}

void AssignModularChoice(ModularPropInstance& Instance, std::string_view Key, int Reading)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    const ModularParameterDescriptor* Parameter = FindParameterDescriptor(Descriptor, Key);
    if (Parameter == nullptr || Parameter->Category != ModularParameterCategory::Choice)
    {
        return;
    }
    const int UpperBound = static_cast<int>(Parameter->Choices.size()) - 1;
    Instance.Choices[std::string(Key)] = std::clamp(Reading, 0, std::max(0, UpperBound));
}

void AssignModularColour(ModularPropInstance& Instance, std::string_view Key, const std::string& HexReading)
{
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    if (FindColourChannelDescriptor(Descriptor, Key) == nullptr)
    {
        return;
    }
    double Rgb[3] = {};
    if (ParseModularColourHex(HexReading, Rgb))
    {
        Instance.Colours[std::string(Key)] = EncodeModularColourHex(Rgb[0], Rgb[1], Rgb[2]);
    }
}

bool QueryModularParameterVisible(const ModularParameterDescriptor& Parameter, const ModularPropInstance& Instance)
{
    if (!Parameter.EnclosingBooleanKey.empty() && !QueryModularBoolean(Instance, Parameter.EnclosingBooleanKey))
    {
        return false;
    }
    if (!Parameter.EnclosingChoiceKey.empty() && QueryModularChoice(Instance, Parameter.EnclosingChoiceKey) != Parameter.EnclosingChoice)
    {
        return false;
    }
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  COLOUR HEX
//------------------------------------------------------------------------------------------------------------------------

bool ParseModularColourHex(const std::string& HexReading, double OutRgb[3]) noexcept
{
    const std::size_t Offset = (!HexReading.empty() && HexReading.front() == '#') ? 1u : 0u;
    if (HexReading.size() != Offset + 6u)
    {
        return false;
    }
    unsigned Components[3] = {};
    for (std::size_t Channel = 0u; Channel < 3u; ++Channel)
    {
        unsigned Accumulator = 0u;
        for (std::size_t Digit = 0u; Digit < 2u; ++Digit)
        {
            const char Ch = HexReading[Offset + Channel * 2u + Digit];
            Accumulator <<= 4u;
            if (Ch >= '0' && Ch <= '9')      Accumulator += static_cast<unsigned>(Ch - '0');
            else if (Ch >= 'a' && Ch <= 'f') Accumulator += static_cast<unsigned>(Ch - 'a' + 10);
            else if (Ch >= 'A' && Ch <= 'F') Accumulator += static_cast<unsigned>(Ch - 'A' + 10);
            else return false;
        }
        Components[Channel] = Accumulator;
    }
    OutRgb[0] = static_cast<double>(Components[0]) / 255.0;
    OutRgb[1] = static_cast<double>(Components[1]) / 255.0;
    OutRgb[2] = static_cast<double>(Components[2]) / 255.0;
    return true;
}

std::string EncodeModularColourHex(double Red, double Green, double Blue)
{
    const auto Component = [](double Reading) -> int
    {
        return static_cast<int>(std::lround(std::clamp(Reading, 0.0, 1.0) * 255.0));
    };
    char Buffer[16] = {};
    std::snprintf(Buffer, sizeof(Buffer), "#%02X%02X%02X", Component(Red), Component(Green), Component(Blue));
    return Buffer;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  INSTANCE VALIDATION
//------------------------------------------------------------------------------------------------------------------------

bool ValidateModularPropInstance(ModularPropInstance& Instance, std::string& OutDiagnostic)
{
    OutDiagnostic.clear();
    if (Instance.Ordinal >= ModularPropOrdinal::Count)
    {
        OutDiagnostic = "Modular prop ordinal out of range";
        return false;
    }
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Instance.Ordinal);
    ModularPropInstance Defaults = ConstructDefaultModularPropInstance(Instance.Ordinal);
    if (Instance.Name.empty())
    {
        Instance.Name = Defaults.Name;
    }

    // Drop readings that belong to another prop, then refill and clamp every descriptor reading.
    std::map<std::string, double> CleanScalars {};
    std::map<std::string, int>    CleanIntegers {};
    std::map<std::string, bool>   CleanBooleans {};
    std::map<std::string, int>    CleanChoices {};
    for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
    {
        const std::string Key(Parameter.Key);
        switch (Parameter.Category)
        {
            case ModularParameterCategory::Scalar:
            {
                const double Reading = Instance.Scalars.contains(Key) ? Instance.Scalars.at(Key) : Parameter.DefaultScalar;
                CleanScalars[Key] = std::clamp(Reading, Parameter.Minimum, Parameter.Maximum);
                break;
            }
            case ModularParameterCategory::Integer:
            {
                const int Reading = Instance.Integers.contains(Key) ? Instance.Integers.at(Key)
                                                                     : static_cast<int>(Parameter.DefaultScalar);
                CleanIntegers[Key] = std::clamp(Reading, static_cast<int>(Parameter.Minimum),
                                                static_cast<int>(Parameter.Maximum));
                break;
            }
            case ModularParameterCategory::Boolean:
                CleanBooleans[Key] = Instance.Booleans.contains(Key) ? Instance.Booleans.at(Key) : Parameter.DefaultBoolean;
                break;
            case ModularParameterCategory::Choice:
            {
                const int Reading = Instance.Choices.contains(Key) ? Instance.Choices.at(Key) : Parameter.DefaultChoice;
                const int UpperBound = static_cast<int>(Parameter.Choices.size()) - 1;
                CleanChoices[Key] = std::clamp(Reading, 0, std::max(0, UpperBound));
                break;
            }
        }
    }
    Instance.Scalars  = std::move(CleanScalars);
    Instance.Integers = std::move(CleanIntegers);
    Instance.Booleans = std::move(CleanBooleans);
    Instance.Choices  = std::move(CleanChoices);

    std::map<std::string, std::string> CleanColours {};
    for (const ModularColourChannelDescriptor& Channel : Descriptor.ColourChannels)
    {
        const std::string Key(Channel.Key);
        const std::string Reading = Instance.Colours.contains(Key) ? Instance.Colours.at(Key)
                                                                    : std::string(Channel.DefaultHex);
        double Rgb[3] = {};
        if (!ParseModularColourHex(Reading, Rgb))
        {
            OutDiagnostic = "Colour channel " + Key + " holds malformed hex \"" + Reading + "\"; reset to default";
            CleanColours[Key] = std::string(Channel.DefaultHex);
        }
        else
        {
            CleanColours[Key] = EncodeModularColourHex(Rgb[0], Rgb[1], Rgb[2]);
        }
    }
    Instance.Colours = std::move(CleanColours);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  TOML SECTION CODEC
//------------------------------------------------------------------------------------------------------------------------

std::string EncodeModularComponentToml(const ModularPropInstance& Instance)
{
    ModularPropInstance Validated = Instance;
    std::string Diagnostic {};
    (void)ValidateModularPropInstance(Validated, Diagnostic);
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Validated.Ordinal);

    std::ostringstream Out {};
    Out << "[ModularComponent]\n";
    Out << "SchemaVersion = 1\n";
    Out << "PropIdentifier = \"" << Descriptor.Identifier << "\"\n";
    Out << "PropCaption = \"" << Descriptor.Caption << "\"\n";
    Out << "InstanceName = \"" << Validated.Name << "\"\n";
    for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
    {
        const std::string Key(Parameter.Key);
        switch (Parameter.Category)
        {
            case ModularParameterCategory::Scalar:
                Out << Key << " = " << FormatScalarReading(Validated.Scalars.at(Key)) << "\n";
                break;
            case ModularParameterCategory::Integer:
                Out << Key << " = " << Validated.Integers.at(Key) << "\n";
                break;
            case ModularParameterCategory::Boolean:
                Out << Key << " = " << (Validated.Booleans.at(Key) ? "true" : "false") << "\n";
                break;
            case ModularParameterCategory::Choice:
                Out << Key << " = " << Validated.Choices.at(Key) << "\n";
                break;
        }
    }
    Out << "\n[ModularComponent.Colours]\n";
    for (const ModularColourChannelDescriptor& Channel : Descriptor.ColourChannels)
    {
        const std::string Key(Channel.Key);
        Out << Key << " = \"" << Validated.Colours.at(Key) << "\"\n";
    }
    return Out.str();
}

bool DecodeModularComponentToml(const std::string& TomlText, ModularPropInstance& OutInstance, std::string& OutDiagnostic)
{
    OutDiagnostic.clear();
    toml::table Parsed {};
    try
    {
        Parsed = toml::parse(TomlText);
    }
    catch (const toml::parse_error& Err)
    {
        OutDiagnostic = std::string("Modular component TOML parse error: ") + std::string(Err.description());
        return false;
    }
    const toml::table* Section = Parsed["ModularComponent"].as_table();
    if (Section == nullptr)
    {
        OutDiagnostic = "TOML holds no [ModularComponent] section";
        return false;
    }
    const std::string Identifier = (*Section)["PropIdentifier"].value_or(std::string{});
    const std::optional<ModularPropOrdinal> Ordinal = ResolveModularPropOrdinal(Identifier);
    if (!Ordinal.has_value())
    {
        OutDiagnostic = "Unknown modular prop identifier \"" + Identifier + "\"";
        return false;
    }

    ModularPropInstance Instance = ConstructDefaultModularPropInstance(*Ordinal);
    Instance.Name = (*Section)["InstanceName"].value_or(Instance.Name);
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(*Ordinal);
    for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
    {
        const std::string Key(Parameter.Key);
        const toml::node* Node = (*Section)[Key].node();
        if (Node == nullptr)
        {
            continue;
        }
        switch (Parameter.Category)
        {
            case ModularParameterCategory::Scalar:
                if (const std::optional<double> Reading = Node->value<double>()) Instance.Scalars[Key] = *Reading;
                break;
            case ModularParameterCategory::Integer:
                if (const std::optional<int64_t> Reading = Node->value<int64_t>()) Instance.Integers[Key] = static_cast<int>(*Reading);
                break;
            case ModularParameterCategory::Boolean:
                if (const std::optional<bool> Reading = Node->value<bool>()) Instance.Booleans[Key] = *Reading;
                break;
            case ModularParameterCategory::Choice:
                if (const std::optional<int64_t> Reading = Node->value<int64_t>()) Instance.Choices[Key] = static_cast<int>(*Reading);
                break;
        }
    }
    if (const toml::table* Colours = (*Section)["Colours"].as_table())
    {
        for (const ModularColourChannelDescriptor& Channel : Descriptor.ColourChannels)
        {
            const std::string Key(Channel.Key);
            if (const std::optional<std::string> Reading = (*Colours)[Key].value<std::string>())
            {
                Instance.Colours[Key] = *Reading;
            }
        }
    }
    if (!ValidateModularPropInstance(Instance, OutDiagnostic))
    {
        return false;
    }
    OutInstance = std::move(Instance);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  .SOLIDARC SAVE / LOAD
//------------------------------------------------------------------------------------------------------------------------

bool SaveModularPropDocument(const SketcherDocument& Document, const ModularPropInstance& Instance,
                             const std::filesystem::path& TargetPath, std::string& OutDiagnostic)
{
    OutDiagnostic.clear();
    Codecs::SolidArcContainerEncodeOptions Options {};
    Options.ModularComponentTomlText = EncodeModularComponentToml(Instance);
    GeometrySpace::Parametric::SolidArcCompileSettings CompileSettings {};
    CompileSettings.AuditSampleCount = 0u;
    const bool Written = Codecs::SolidArcContainerEncoder::EncodeDocumentToFile(
        Document, TargetPath, CompileSettings, {}, nullptr, OutDiagnostic, Options);
    if (!Written && OutDiagnostic.empty())
    {
        OutDiagnostic = "Failed to write .solidarc container to " + TargetPath.string();
    }
    return Written;
}

bool LoadModularPropInstanceFromSolidArc(const std::filesystem::path& SourcePath, ModularPropInstance& OutInstance,
                                         std::string& OutDiagnostic)
{
    OutDiagnostic.clear();
    Codecs::SolidArcRuntimeDocument Runtime {};
    if (!Codecs::SolidArcContainerDecoder::DecodeFromFile(SourcePath, Runtime, OutDiagnostic))
    {
        return false;
    }
    if (Runtime.AuthoringTomlText.empty())
    {
        OutDiagnostic = "Container carries no authoring header: " + SourcePath.string();
        return false;
    }
    return DecodeModularComponentToml(Runtime.AuthoringTomlText, OutInstance, OutDiagnostic);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  PROCEDURAL BUILDERS
//------------------------------------------------------------------------------------------------------------------------

namespace
{

[[nodiscard]] OrthonormalBasis ConstructBasisXY(Vector3 Origin) noexcept
{
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 1.0, 0.0, 0.0 };
    Basis.YAxis  = { 0.0, 1.0, 0.0 };
    Basis.ZAxis  = { 0.0, 0.0, 1.0 };
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructBasisXZ(Vector3 Origin) noexcept
{
    // Sketch +X -> World +X, Sketch +Y -> World +Z, Extrude -> World -Y
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 1.0, 0.0, 0.0 };
    Basis.YAxis  = { 0.0, 0.0, 1.0 };
    Basis.ZAxis  = { 0.0, -1.0, 0.0 };
    return Basis;
}

[[nodiscard]] OrthonormalBasis ConstructBasisYZ(Vector3 Origin) noexcept
{
    // Sketch +X -> World +Y, Sketch +Y -> World +Z, Extrude -> World +X
    OrthonormalBasis Basis {};
    Basis.Origin = Origin;
    Basis.XAxis  = { 0.0, 1.0, 0.0 };
    Basis.YAxis  = { 0.0, 0.0, 1.0 };
    Basis.ZAxis  = { 1.0, 0.0, 0.0 };
    return Basis;
}

[[nodiscard]] std::string NumberedCaption(const std::string& Stem, int Index)
{
    char Buffer[64] = {};
    std::snprintf(Buffer, sizeof(Buffer), "%s %02d", Stem.c_str(), Index);
    return Buffer;
}

// 📝 Atomic authoring accumulator over one Sketcher document (same pattern as SolidArcProductionEquipment):
//    every part is an editable sketch + sweep step; a refusal stops the build with its reason recorded.
struct ModularBuildRecorder
{
    SketcherDocument&            Document;
    std::string&                 Diagnostic;
    const ModularPropDescriptor& Descriptor;
    bool                         HealthyCondition = true;

    bool NoteOutcome(const SketcherCommandOutcome& Outcome, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return false;
        }
        if (!Outcome.AcceptedCondition)
        {
            HealthyCondition = false;
            Diagnostic       = std::string(ContextLabel) + ": " + Outcome.Refusal;
            return false;
        }
        return true;
    }

    [[nodiscard]] std::string LatestStepLabel() const
    {
        return Document.Tree.Steps.empty() ? std::string{} : Document.Tree.Steps.back().Label;
    }

    [[nodiscard]] std::string LatestBodyKey() const
    {
        return Document.Summary.Bodies.empty() ? std::string{} : Document.Summary.Bodies.back().Key;
    }

    [[nodiscard]] FeatureCombination ResolveInitialOrSeparate(FeatureCombination Requested) const noexcept
    {
        const bool AnySolidPresent = std::any_of(
            Document.Summary.Bodies.begin(), Document.Summary.Bodies.end(),
            [](const SketcherBodyFigures& Entry) { return !Entry.SheetCondition; });
        if (!AnySolidPresent && Requested == FeatureCombination::Separate)
        {
            return FeatureCombination::New;
        }
        if (AnySolidPresent && Requested == FeatureCombination::New)
        {
            return FeatureCombination::Separate;
        }
        return Requested;
    }

    // Caption plus channel MatCap finish. An empty channel key leaves the document default finish.
    void StyleBody(const std::string& BodyKey, const std::string& CaptionText, std::string_view ChannelKey)
    {
        if (!HealthyCondition || BodyKey.empty())
        {
            return;
        }
        Document.Captions[BodyKey] = CaptionText;
        for (SketcherBodyFigures& BodyEntry : Document.Summary.Bodies)
        {
            if (BodyEntry.Key == BodyKey)
            {
                BodyEntry.Caption = CaptionText;
            }
        }
        if (ChannelKey.empty())
        {
            return;
        }
        const ModularColourChannelDescriptor* Channel = FindColourChannelDescriptor(Descriptor, ChannelKey);
        if (Channel == nullptr)
        {
            return;
        }
        Document.Selection        = {};
        Document.Selection.Bodies = { BodyKey };
        const SketcherCommandOutcome Out = AssignSketcherMatcap(Document, std::string(Channel->MatcapName));
        if (!Out.AcceptedCondition && Out.Refusal.find("already shows") == std::string::npos)
        {
            HealthyCondition = false;
            Diagnostic       = "AssignSketcherMatcap(" + CaptionText + "): " + Out.Refusal;
        }
        Document.Selection = {};
    }

    std::string ExtrudeCenteredRect(
        const OrthonormalBasis& Plane, double CenterU, double CenterV, double SpanU, double SpanV,
        double Distance, FeatureCombination Combination, const std::string& TargetBody, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Rectangle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = { { CenterU, CenterV }, { CenterU + 0.5 * SpanU, CenterV + 0.5 * SpanV } };
        if (!NoteOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel          = LatestStepLabel();
        const FeatureCombination EffectiveComb = ResolveInitialOrSeparate(Combination);
        const std::string EffectiveTarget      = (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate)
                                                     ? std::string{} : TargetBody;
        if (!NoteOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, EffectiveComb, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string ExtrudeCircle(
        const OrthonormalBasis& Plane, double CenterU, double CenterV, double Radius,
        double Distance, FeatureCombination Combination, const std::string& TargetBody, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Circle;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.CentreCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = { { CenterU, CenterV }, { CenterU + Radius, CenterV } };
        if (!NoteOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel          = LatestStepLabel();
        const FeatureCombination EffectiveComb = ResolveInitialOrSeparate(Combination);
        const std::string EffectiveTarget      = (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate)
                                                     ? std::string{} : TargetBody;
        if (!NoteOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, EffectiveComb, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    std::string ExtrudeClosedPolyline(
        const OrthonormalBasis& Plane, const std::vector<Vector2>& Contour,
        double Distance, FeatureCombination Combination, const std::string& TargetBody, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Line;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.ClosedCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = Contour;
        if (!NoteOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel          = LatestStepLabel();
        const FeatureCombination EffectiveComb = ResolveInitialOrSeparate(Combination);
        const std::string EffectiveTarget      = (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate)
                                                     ? std::string{} : TargetBody;
        if (!NoteOutcome(ExtrudeSketcherSketch(Document, SketchLabel, Distance, EffectiveComb, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    // Revolves a closed meridian polyline (Radius >= 0, AxialOffset) around the sketch Y-axis.
    std::string RevolveMeridian(
        const OrthonormalBasis& Plane, const std::vector<Vector2>& MeridianPoints,
        double AngleRadians, FeatureCombination Combination, const std::string& TargetBody, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        SketcherDrawingRequest SketchReq {};
        SketchReq.Kind            = SketcherDrawingCategory::Line;
        SketchReq.PlaneCondition  = true;
        SketchReq.Plane           = Plane;
        SketchReq.ClosedCondition = true;
        SketchReq.FillCondition   = true;
        SketchReq.Points          = MeridianPoints;
        if (!NoteOutcome(DrawSketcherSketch(Document, SketchReq), ContextLabel))
        {
            return {};
        }
        const std::string SketchLabel = LatestStepLabel();
        SketcherRevolveAxis Axis {};
        Axis.Line      = -1;
        Axis.Origin    = { 0.0, 0.0 };
        Axis.Direction = { 0.0, 1.0 };
        const FeatureCombination EffectiveComb = ResolveInitialOrSeparate(Combination);
        const std::string EffectiveTarget      = (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate)
                                                     ? std::string{} : TargetBody;
        if (!NoteOutcome(RevolveSketcherSketch(Document, SketchLabel, Axis, AngleRadians, EffectiveComb, EffectiveTarget), ContextLabel))
        {
            return {};
        }
        return (EffectiveComb == FeatureCombination::New || EffectiveComb == FeatureCombination::Separate) ? LatestBodyKey() : TargetBody;
    }

    // Straight tube between two world points: a line sketch on a frame spanned by the segment, piped.
    std::string TubeBetween(Vector3 Start, Vector3 End, double Radius, const char* ContextLabel)
    {
        if (!HealthyCondition)
        {
            return {};
        }
        const Vector3 Delta = End - Start;
        const double SegmentLength = Length(Delta);
        if (!(SegmentLength > 1.0e-6) || !(Radius > 0.0))
        {
            HealthyCondition = false;
            Diagnostic       = std::string(ContextLabel) + ": degenerate tube segment";
            return {};
        }
        const Vector3 XAxis = Delta * (1.0 / SegmentLength);
        const Vector3 Reference = std::abs(XAxis.Z) < 0.9 ? Vector3{ 0.0, 0.0, 1.0 } : Vector3{ 0.0, 1.0, 0.0 };
        const Vector3 YAxis = Normalize(Reference - XAxis * Dot(Reference, XAxis));
        OrthonormalBasis Plane {};
        Plane.Origin = Start;
        Plane.XAxis  = XAxis;
        Plane.YAxis  = YAxis;
        Plane.ZAxis  = Cross(XAxis, YAxis);

        SketcherDrawingRequest PathReq {};
        PathReq.Kind            = SketcherDrawingCategory::Line;
        PathReq.PlaneCondition  = true;
        PathReq.Plane           = Plane;
        PathReq.ClosedCondition = false;
        PathReq.FillCondition   = false;
        PathReq.Points          = { { 0.0, 0.0 }, { SegmentLength, 0.0 } };
        if (!NoteOutcome(DrawSketcherSketch(Document, PathReq), ContextLabel))
        {
            return {};
        }
        const std::string PathLabel            = LatestStepLabel();
        const FeatureCombination EffectiveComb = ResolveInitialOrSeparate(FeatureCombination::Separate);
        if (!NoteOutcome(PipeSketcherPath(Document, PathLabel, Radius, EffectiveComb, {}), ContextLabel))
        {
            return {};
        }
        return LatestBodyKey();
    }

    // Axis-aligned box from its minimum corner; the workhorse part of the library.
    std::string Box(Vector3 Minimum, Vector3 Size, const std::string& CaptionText, std::string_view ChannelKey)
    {
        const std::string Key = ExtrudeCenteredRect(
            ConstructBasisXY(Minimum), 0.5 * Size.X, 0.5 * Size.Y, Size.X, Size.Y, Size.Z,
            FeatureCombination::Separate, {}, CaptionText.c_str());
        StyleBody(Key, CaptionText, ChannelKey);
        return Key;
    }

    std::string VerticalCylinder(double CenterX, double CenterY, double BaseZ, double Radius, double Height,
                                 const std::string& CaptionText, std::string_view ChannelKey)
    {
        const std::string Key = ExtrudeCircle(
            ConstructBasisXY({ CenterX, CenterY, BaseZ }), 0.0, 0.0, Radius, Height,
            FeatureCombination::Separate, {}, CaptionText.c_str());
        StyleBody(Key, CaptionText, ChannelKey);
        return Key;
    }

    std::string CylinderAlongX(double CenterY, double CenterZ, double StartX, double LengthSpan, double Radius,
                               const std::string& CaptionText, std::string_view ChannelKey)
    {
        const std::string Key = ExtrudeCircle(
            ConstructBasisYZ({ StartX, CenterY, CenterZ }), 0.0, 0.0, Radius, LengthSpan,
            FeatureCombination::Separate, {}, CaptionText.c_str());
        StyleBody(Key, CaptionText, ChannelKey);
        return Key;
    }

    // Cylinder whose axis runs along -Y from FrontY (the XZ sketch plane extrudes toward the viewer).
    std::string CylinderAlongY(double CenterX, double CenterZ, double FrontY, double LengthSpan, double Radius,
                               const std::string& CaptionText, std::string_view ChannelKey)
    {
        const std::string Key = ExtrudeCircle(
            ConstructBasisXZ({ CenterX, FrontY, CenterZ }), 0.0, 0.0, Radius, LengthSpan,
            FeatureCombination::Separate, {}, CaptionText.c_str());
        StyleBody(Key, CaptionText, ChannelKey);
        return Key;
    }
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  STAIR
//------------------------------------------------------------------------------------------------------------------------

void ConstructStair(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Width      = QueryModularScalar(Instance, "StepWidth");
    const double TreadDepth = QueryModularScalar(Instance, "TreadDepth");
    const double Rise       = QueryModularScalar(Instance, "StepRise");
    const double TreadT     = QueryModularScalar(Instance, "TreadThickness");
    const int    Count      = QueryModularInteger(Instance, "StepCount");
    const double TotalRun   = TreadDepth * static_cast<double>(Count);
    const double TotalRise  = Rise * static_cast<double>(Count);
    const bool   Solid      = QueryModularBoolean(Instance, "SolidProfileEnabled");

    if (Solid)
    {
        // One sawtooth profile extruded across the width: treads and risers in a single body.
        std::vector<Vector2> Contour {};
        Contour.push_back({ 0.0, 0.0 });
        Contour.push_back({ TotalRun, 0.0 });
        Contour.push_back({ TotalRun, TotalRise });
        for (int Step = Count - 1; Step >= 0; --Step)
        {
            Contour.push_back({ static_cast<double>(Step) * TreadDepth, static_cast<double>(Step + 1) * Rise });
            if (Step > 0)
            {
                Contour.push_back({ static_cast<double>(Step) * TreadDepth, static_cast<double>(Step) * Rise });
            }
        }
        const std::string Key = Rec.ExtrudeClosedPolyline(
            ConstructBasisYZ({ -0.5 * Width, 0.0, 0.0 }), Contour, Width,
            FeatureCombination::Separate, {}, "Stair solid profile");
        Rec.StyleBody(Key, "Stair Flight", "Tread");
    }
    else
    {
        for (int Step = 0; Step < Count; ++Step)
        {
            Rec.Box({ -0.5 * Width, static_cast<double>(Step) * TreadDepth, static_cast<double>(Step) * Rise },
                    { Width, TreadDepth, TreadT }, NumberedCaption("Tread", Step + 1), "Tread");
        }
        if (QueryModularBoolean(Instance, "ClosedRiserEnabled") && Rise > TreadT)
        {
            for (int Step = 1; Step < Count; ++Step)
            {
                Rec.Box({ -0.5 * Width, static_cast<double>(Step) * TreadDepth - 0.02,
                          static_cast<double>(Step - 1) * Rise + TreadT },
                        { Width, 0.02, Rise - TreadT }, NumberedCaption("Riser", Step), "Stringer");
            }
        }
        if (QueryModularBoolean(Instance, "StringersEnabled"))
        {
            const double StringerT     = QueryModularScalar(Instance, "StringerThickness");
            const double StringerDepth = QueryModularScalar(Instance, "StringerDepth");
            // Tapered diagonal band under the tread underside line, deep at the top end of the flight.
            const std::vector<Vector2> Band {
                { 0.0, 0.0 },
                { TotalRun, TotalRise - StringerDepth },
                { TotalRun, TotalRise },
            };
            const std::string LeftKey = Rec.ExtrudeClosedPolyline(
                ConstructBasisYZ({ -0.5 * Width, 0.0, 0.0 }), Band, StringerT,
                FeatureCombination::Separate, {}, "Stair stringer left");
            Rec.StyleBody(LeftKey, "Stringer Left", "Stringer");
            const std::string RightKey = Rec.ExtrudeClosedPolyline(
                ConstructBasisYZ({ 0.5 * Width - StringerT, 0.0, 0.0 }), Band, StringerT,
                FeatureCombination::Separate, {}, "Stair stringer right");
            Rec.StyleBody(RightKey, "Stringer Right", "Stringer");
        }
    }

    if (!QueryModularBoolean(Instance, "RailingEnabled"))
    {
        return;
    }
    const int    Sides         = QueryModularChoice(Instance, "RailingSides");
    const double RailHeight    = QueryModularScalar(Instance, "RailHeight");
    const double RailRadius    = QueryModularScalar(Instance, "RailTubeRadius");
    const double NewelSize     = QueryModularScalar(Instance, "NewelPostSize");
    const double BalusterSpace = QueryModularScalar(Instance, "BalusterSpacing");
    const double Inset         = std::max(0.5 * NewelSize, 0.05);
    const int    Stride        = std::max(1, static_cast<int>(std::lround(BalusterSpace / std::max(TreadDepth, 1.0e-6))));

    const auto BuildSide = [&](double SideSign, const char* SideLabel)
    {
        const double X = SideSign * (0.5 * Width - Inset);
        Rec.Box({ X - 0.5 * NewelSize, -0.5 * NewelSize, 0.0 }, { NewelSize, NewelSize, Rise + RailHeight },
                std::string("Newel Bottom ") + SideLabel, "Railing");
        Rec.Box({ X - 0.5 * NewelSize, TotalRun - NewelSize, TotalRise - (Solid ? Rise : TreadT) },
                { NewelSize, NewelSize, (Solid ? Rise : TreadT) + RailHeight },
                std::string("Newel Top ") + SideLabel, "Railing");
        const std::string RailKey = Rec.TubeBetween(
            { X, -0.05, Rise + RailHeight }, { X, TotalRun + 0.05, TotalRise + RailHeight },
            RailRadius, "Stair handrail");
        Rec.StyleBody(RailKey, std::string("Handrail ") + SideLabel, "Railing");
        int BalusterIndex = 0;
        for (int Step = 0; Step < Count; Step += Stride)
        {
            const double TopZ = Solid ? static_cast<double>(Step + 1) * Rise
                                      : static_cast<double>(Step) * Rise + TreadT;
            const double CenterY = static_cast<double>(Step) * TreadDepth + 0.5 * TreadDepth;
            Rec.VerticalCylinder(X, CenterY, TopZ, 0.55 * RailRadius, RailHeight,
                                 NumberedCaption(std::string("Baluster ") + SideLabel, ++BalusterIndex), "Railing");
        }
    };
    if (Sides == 0 || Sides == 2) BuildSide(-1.0, "Left");
    if (Sides == 1 || Sides == 2) BuildSide(1.0, "Right");
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  LADDER
//------------------------------------------------------------------------------------------------------------------------

void ConstructLadder(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Height  = QueryModularScalar(Instance, "LadderHeight");
    const double Width   = QueryModularScalar(Instance, "LadderWidth");
    const double Section = QueryModularScalar(Instance, "RailSection");
    const double RungR   = QueryModularScalar(Instance, "RungRadius");
    const double Spacing = QueryModularScalar(Instance, "RungSpacing");

    for (const double Sign : { -1.0, 1.0 })
    {
        const double CenterX = Sign * (0.5 * Width - 0.5 * Section);
        Rec.Box({ CenterX - 0.5 * Section, -0.5 * Section, 0.0 }, { Section, Section, Height },
                Sign < 0.0 ? "Rail Left" : "Rail Right", "Rails");
    }
    int RungIndex = 0;
    for (double Z = Spacing; Z < Height - 0.08; Z += Spacing)
    {
        Rec.CylinderAlongX(0.0, Z, -0.5 * Width + Section, Width - 2.0 * Section, RungR,
                           NumberedCaption("Rung", ++RungIndex), "Rungs");
    }
    if (!QueryModularBoolean(Instance, "WallBracketsEnabled"))
    {
        return;
    }
    const double Standoff = QueryModularScalar(Instance, "StandoffDepth");
    const double BracketT = QueryModularScalar(Instance, "BracketThickness");
    int BracketIndex = 0;
    for (const double HeightFraction : { 0.25, 0.75 })
    {
        const double Z = HeightFraction * Height;
        for (const double Sign : { -1.0, 1.0 })
        {
            const double CenterX = Sign * (0.5 * Width - 0.5 * Section);
            Rec.Box({ CenterX - 0.5 * BracketT, 0.5 * Section, Z - 0.5 * BracketT }, { BracketT, Standoff, BracketT },
                    NumberedCaption("Bracket", ++BracketIndex), "Rails");
            Rec.Box({ CenterX - 0.045, 0.5 * Section + Standoff, Z - 0.07 }, { 0.09, 0.02, 0.14 },
                    NumberedCaption("Wall Plate", BracketIndex), "Rails");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  RAMP
//------------------------------------------------------------------------------------------------------------------------

void ConstructRamp(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double LengthSpan = QueryModularScalar(Instance, "RampLength");
    const double Width      = QueryModularScalar(Instance, "RampWidth");
    const double Rise       = QueryModularScalar(Instance, "RampRise");
    const double Thickness  = QueryModularScalar(Instance, "RampThickness");

    const std::vector<Vector2> Wedge {
        { 0.0, 0.0 },
        { LengthSpan, Rise },
        { LengthSpan, Rise - Thickness },
    };
    const std::string DeckKey = Rec.ExtrudeClosedPolyline(
        ConstructBasisYZ({ -0.5 * Width, 0.0, 0.0 }), Wedge, Width,
        FeatureCombination::Separate, {}, "Ramp deck slab");
    Rec.StyleBody(DeckKey, "Ramp Deck", "Deck");

    if (QueryModularBoolean(Instance, "KerbsEnabled"))
    {
        const double KerbH = QueryModularScalar(Instance, "KerbHeight");
        const double KerbT = QueryModularScalar(Instance, "KerbThickness");
        const std::vector<Vector2> KerbBand {
            { 0.0, 0.0 },
            { LengthSpan, Rise },
            { LengthSpan, Rise + KerbH },
            { 0.0, KerbH },
        };
        const std::string LeftKey = Rec.ExtrudeClosedPolyline(
            ConstructBasisYZ({ -0.5 * Width, 0.0, 0.0 }), KerbBand, KerbT,
            FeatureCombination::Separate, {}, "Ramp kerb left");
        Rec.StyleBody(LeftKey, "Kerb Left", "Kerb");
        const std::string RightKey = Rec.ExtrudeClosedPolyline(
            ConstructBasisYZ({ 0.5 * Width - KerbT, 0.0, 0.0 }), KerbBand, KerbT,
            FeatureCombination::Separate, {}, "Ramp kerb right");
        Rec.StyleBody(RightKey, "Kerb Right", "Kerb");
    }

    if (!QueryModularBoolean(Instance, "LandingEnabled"))
    {
        return;
    }
    const double LandingDepth = QueryModularScalar(Instance, "LandingDepth");
    Rec.Box({ -0.5 * Width, LengthSpan, Rise - Thickness }, { Width, LandingDepth, Thickness }, "Landing", "Deck");
    if (Rise > Thickness)
    {
        constexpr double LegSize = 0.07;
        Rec.Box({ -0.5 * Width + 0.05, LengthSpan + LandingDepth - 0.12, 0.0 }, { LegSize, LegSize, Rise - Thickness },
                "Landing Leg Left", "Kerb");
        Rec.Box({ 0.5 * Width - 0.05 - LegSize, LengthSpan + LandingDepth - 0.12, 0.0 }, { LegSize, LegSize, Rise - Thickness },
                "Landing Leg Right", "Kerb");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  DOOR UNIT
//------------------------------------------------------------------------------------------------------------------------

void ConstructDoorUnit(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double W  = QueryModularScalar(Instance, "OpeningWidth");
    const double H  = QueryModularScalar(Instance, "OpeningHeight");
    const double FW = QueryModularScalar(Instance, "FrameWidth");
    const double FD = QueryModularScalar(Instance, "FrameDepth");

    Rec.Box({ -0.5 * W - FW, -0.5 * FD, 0.0 }, { FW, FD, H + FW }, "Jamb Left", "Frame");
    Rec.Box({ 0.5 * W, -0.5 * FD, 0.0 }, { FW, FD, H + FW }, "Jamb Right", "Frame");
    Rec.Box({ -0.5 * W - FW, -0.5 * FD, H }, { W + 2.0 * FW, FD, FW }, "Head", "Frame");

    if (QueryModularBoolean(Instance, "ThresholdEnabled"))
    {
        Rec.Box({ -0.5 * W, -0.5 * FD, 0.0 }, { W, FD, QueryModularScalar(Instance, "ThresholdHeight") },
                "Threshold", "Threshold");
    }
    if (!QueryModularBoolean(Instance, "LeafEnabled"))
    {
        return;
    }
    const double LeafT = QueryModularScalar(Instance, "LeafThickness");
    Rec.Box({ -0.5 * W + 0.01, -0.5 * LeafT, 0.01 }, { W - 0.02, LeafT, H - 0.02 }, "Leaf", "Leaf");
    Rec.Box({ -0.28 * W, -0.5 * LeafT - 0.012, 0.18 }, { 0.56 * W, 0.012, 0.45 * H - 0.18 }, "Panel Lower", "Leaf");
    Rec.Box({ -0.28 * W, -0.5 * LeafT - 0.012, 0.55 * H }, { 0.56 * W, 0.012, 0.45 * H - 0.18 }, "Panel Upper", "Leaf");

    const double HandleH = QueryModularScalar(Instance, "HandleHeight");
    const double Direction = QueryModularChoice(Instance, "HandleSide") == 0 ? 1.0 : -1.0;
    const double HandleX = QueryModularChoice(Instance, "HandleSide") == 0 ? -0.5 * W + 0.12 : 0.5 * W - 0.12;
    Rec.CylinderAlongY(HandleX, HandleH, -0.5 * LeafT, 0.012, 0.028, "Handle Rose", "Threshold");
    const std::string StemKey = Rec.TubeBetween({ HandleX, -0.5 * LeafT, HandleH }, { HandleX, -0.5 * LeafT - 0.055, HandleH },
                                                0.009, "Handle stem");
    Rec.StyleBody(StemKey, "Handle Stem", "Threshold");
    const std::string LeverKey = Rec.TubeBetween(
        { HandleX, -0.5 * LeafT - 0.055, HandleH }, { HandleX + Direction * 0.13, -0.5 * LeafT - 0.055, HandleH },
        0.011, "Handle lever");
    Rec.StyleBody(LeverKey, "Handle Lever", "Threshold");
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  WINDOW UNIT
//------------------------------------------------------------------------------------------------------------------------

void ConstructWindowUnit(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double W  = QueryModularScalar(Instance, "OpeningWidth");
    const double H  = QueryModularScalar(Instance, "OpeningHeight");
    const double FW = QueryModularScalar(Instance, "FrameWidth");
    const double FD = QueryModularScalar(Instance, "FrameDepth");

    Rec.Box({ -0.5 * W - FW, -0.5 * FD, 0.0 }, { W + 2.0 * FW, FD, FW }, "Frame Bottom", "Frame");
    Rec.Box({ -0.5 * W - FW, -0.5 * FD, FW + H }, { W + 2.0 * FW, FD, FW }, "Frame Top", "Frame");
    Rec.Box({ -0.5 * W - FW, -0.5 * FD, FW }, { FW, FD, H }, "Frame Left", "Frame");
    Rec.Box({ 0.5 * W, -0.5 * FD, FW }, { FW, FD, H }, "Frame Right", "Frame");

    if (QueryModularBoolean(Instance, "SillEnabled"))
    {
        const double SillD = QueryModularScalar(Instance, "SillDepth");
        const double SillT = QueryModularScalar(Instance, "SillThickness");
        Rec.Box({ -0.5 * W - FW - 0.02, -SillD, FW - SillT }, { W + 2.0 * FW + 0.04, SillD + 0.5 * FD, SillT },
                "Sill", "Sill");
    }
    if (QueryModularBoolean(Instance, "GlazingEnabled"))
    {
        const double GlassT = QueryModularScalar(Instance, "GlassThickness");
        Rec.Box({ -0.5 * W, -0.5 * GlassT, FW }, { W, GlassT, H }, "Glazing", "Glazing");
    }
    if (!QueryModularBoolean(Instance, "MuntinsEnabled"))
    {
        return;
    }
    const int Columns = QueryModularInteger(Instance, "MuntinColumns");
    const int Rows    = QueryModularInteger(Instance, "MuntinRows");
    for (int Col = 1; Col < Columns; ++Col)
    {
        const double X = -0.5 * W + W * static_cast<double>(Col) / static_cast<double>(Columns);
        Rec.Box({ X - 0.015, -0.02, FW }, { 0.03, 0.04, H }, NumberedCaption("Muntin Vertical", Col), "Frame");
    }
    for (int Row = 1; Row < Rows; ++Row)
    {
        const double Z = FW + H * static_cast<double>(Row) / static_cast<double>(Rows);
        Rec.Box({ -0.5 * W, -0.02, Z - 0.015 }, { W, 0.04, 0.03 }, NumberedCaption("Muntin Horizontal", Row), "Frame");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  BARRIER PANEL
//------------------------------------------------------------------------------------------------------------------------

void ConstructBarrierPanel(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double LengthSpan = QueryModularScalar(Instance, "PanelLength");
    const double Height     = QueryModularScalar(Instance, "PanelHeight");
    const double PostSize   = QueryModularScalar(Instance, "PostSize");
    const int    RailCount  = QueryModularInteger(Instance, "RailCount");
    const double BoardH     = QueryModularScalar(Instance, "BoardHeight");
    const double RailT      = QueryModularScalar(Instance, "RailThickness");

    const int PostCount = std::max(2, static_cast<int>(std::lround(LengthSpan / 1.5)) + 1);
    for (int Post = 0; Post < PostCount; ++Post)
    {
        const double X = -0.5 * LengthSpan
                       + LengthSpan * static_cast<double>(Post) / static_cast<double>(PostCount - 1);
        Rec.Box({ X - 0.5 * PostSize, -0.5 * PostSize, 0.0 }, { PostSize, PostSize, Height },
                NumberedCaption("Post", Post + 1), "Posts");
        Rec.Box({ X - 0.7 * PostSize, -0.7 * PostSize, Height }, { 1.4 * PostSize, 1.4 * PostSize, 0.035 },
                NumberedCaption("Post Cap", Post + 1), "Posts");
    }
    for (int Rail = 0; Rail < RailCount; ++Rail)
    {
        const double CenterZ = Height * static_cast<double>(Rail + 1) / static_cast<double>(RailCount + 1);
        Rec.Box({ -0.5 * LengthSpan, -0.5 * RailT, CenterZ - 0.5 * BoardH }, { LengthSpan, RailT, BoardH },
                NumberedCaption("Rail", Rail + 1), "Timber");
    }
    if (!QueryModularBoolean(Instance, "PicketsEnabled"))
    {
        return;
    }
    const double PicketW   = QueryModularScalar(Instance, "PicketWidth");
    const double PicketGap = QueryModularScalar(Instance, "PicketGap");
    const double Step      = PicketW + PicketGap;
    const int    Count     = std::max(1, static_cast<int>(std::floor((LengthSpan + PicketGap) / Step)));
    const double SpanUsed  = static_cast<double>(Count) * PicketW + static_cast<double>(Count - 1) * PicketGap;
    double X = -0.5 * SpanUsed;
    for (int Picket = 0; Picket < Count; ++Picket)
    {
        Rec.Box({ X, 0.035, 0.0 }, { PicketW, 0.02, Height }, NumberedCaption("Picket", Picket + 1), "Timber");
        X += Step;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  PLATFORM DECK
//------------------------------------------------------------------------------------------------------------------------

void ConstructPlatformDeck(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Width  = QueryModularScalar(Instance, "DeckWidth");
    const double Depth  = QueryModularScalar(Instance, "DeckDepth");
    const double Height = QueryModularScalar(Instance, "DeckHeight");
    const double Thick  = QueryModularScalar(Instance, "DeckThickness");

    if (QueryModularBoolean(Instance, "DeckBoardsEnabled"))
    {
        const double PlankW   = QueryModularScalar(Instance, "PlankWidth");
        const int    PlankN   = std::max(1, static_cast<int>(std::ceil(Depth / PlankW)));
        const double ActualW  = Depth / static_cast<double>(PlankN);
        for (int Plank = 0; Plank < PlankN; ++Plank)
        {
            Rec.Box({ -0.5 * Width, -0.5 * Depth + static_cast<double>(Plank) * ActualW, Height - Thick },
                    { Width, ActualW - 0.004, Thick }, NumberedCaption("Board", Plank + 1), "Deck");
        }
    }
    else
    {
        Rec.Box({ -0.5 * Width, -0.5 * Depth, Height - Thick }, { Width, Depth, Thick }, "Deck", "Deck");
    }

    if (QueryModularBoolean(Instance, "SkirtEnabled") && Height - Thick > 0.12)
    {
        Rec.Box({ -0.5 * Width, -0.5 * Depth, Height - Thick - 0.12 }, { Width, 0.03, 0.12 }, "Skirt Front", "Legs");
        Rec.Box({ -0.5 * Width, 0.5 * Depth - 0.03, Height - Thick - 0.12 }, { Width, 0.03, 0.12 }, "Skirt Back", "Legs");
        Rec.Box({ -0.5 * Width, -0.5 * Depth, Height - Thick - 0.12 }, { 0.03, Depth, 0.12 }, "Skirt Left", "Legs");
        Rec.Box({ 0.5 * Width - 0.03, -0.5 * Depth, Height - Thick - 0.12 }, { 0.03, Depth, 0.12 }, "Skirt Right", "Legs");
    }
    if (!QueryModularBoolean(Instance, "LegsEnabled") || Height - Thick <= 0.0)
    {
        return;
    }
    const double LegSize  = QueryModularScalar(Instance, "LegSize");
    const double LegInset = QueryModularScalar(Instance, "LegInset");
    const double CornerX[2] = { -0.5 * Width + LegInset, 0.5 * Width - LegInset - LegSize };
    const double CornerY[2] = { -0.5 * Depth + LegInset, 0.5 * Depth - LegInset - LegSize };
    int LegIndex = 0;
    for (const double CornerYValue : CornerY)
    {
        for (const double CornerXValue : CornerX)
        {
            Rec.Box({ CornerXValue, CornerYValue, 0.0 }, { LegSize, LegSize, Height - Thick },
                    NumberedCaption("Leg", ++LegIndex), "Legs");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  WALKWAY
//------------------------------------------------------------------------------------------------------------------------

void ConstructWalkway(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Span    = QueryModularScalar(Instance, "SpanLength");
    const double Width   = QueryModularScalar(Instance, "WalkwayWidth");
    const double Height  = QueryModularScalar(Instance, "DeckHeight");
    const double Thick   = QueryModularScalar(Instance, "DeckThickness");

    Rec.Box({ -0.5 * Span, -0.5 * Width, Height - Thick }, { Span, Width, Thick }, "Deck", "Deck");

    if (QueryModularBoolean(Instance, "SupportsEnabled") && Height - Thick > 0.0)
    {
        const double Spacing   = QueryModularScalar(Instance, "SupportSpacing");
        const double SupportS  = QueryModularScalar(Instance, "SupportSize");
        const int    PairCount = std::max(1, static_cast<int>(std::lround((Span - 0.6) / Spacing)));
        for (int Pair = 0; Pair < PairCount; ++Pair)
        {
            const double X = PairCount == 1 ? 0.0
                                            : -0.5 * Span + 0.3 + (Span - 0.6) * static_cast<double>(Pair)
                                                  / static_cast<double>(PairCount - 1);
            Rec.Box({ X - 0.5 * SupportS, -0.5 * Width + 0.05, 0.0 }, { SupportS, SupportS, Height - Thick },
                    NumberedCaption("Support Post", Pair + 1), "Supports");
            Rec.Box({ X - 0.5 * SupportS, 0.5 * Width - 0.05 - SupportS, 0.0 }, { SupportS, SupportS, Height - Thick },
                    NumberedCaption("Support Post", PairCount + Pair + 1), "Supports");
            if (Height - Thick - SupportS > 0.0)
            {
                Rec.Box({ X - 0.5 * SupportS, -0.5 * Width + 0.05, Height - Thick - SupportS },
                        { SupportS, Width - 0.1, SupportS }, NumberedCaption("Cross Beam", Pair + 1), "Supports");
            }
        }
    }

    if (!QueryModularBoolean(Instance, "RailingEnabled"))
    {
        return;
    }
    const int    Sides    = QueryModularChoice(Instance, "RailingSides");
    const double RailH    = QueryModularScalar(Instance, "RailHeight");
    const double RailR    = QueryModularScalar(Instance, "RailTubeRadius");
    const double BalSpace = QueryModularScalar(Instance, "BalusterSpacing");
    const auto BuildSide = [&](double SideSign, const char* SideLabel)
    {
        const double Y = SideSign * (0.5 * Width - 0.05);
        Rec.CylinderAlongX(Y, Height + RailH, -0.5 * Span, Span, RailR,
                           std::string("Handrail ") + SideLabel, "Railing");
        const int BalusterN = std::max(2, static_cast<int>(std::floor(Span / BalSpace)) + 1);
        for (int Baluster = 0; Baluster < BalusterN; ++Baluster)
        {
            const double X = -0.5 * Span + Span * static_cast<double>(Baluster) / static_cast<double>(BalusterN - 1);
            Rec.VerticalCylinder(X, Y, Height, 0.55 * RailR, RailH,
                                 NumberedCaption(std::string("Baluster ") + SideLabel, Baluster + 1), "Railing");
        }
    };
    if (Sides == 0 || Sides == 2) BuildSide(-1.0, "Left");
    if (Sides == 1 || Sides == 2) BuildSide(1.0, "Right");
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  DESK
//------------------------------------------------------------------------------------------------------------------------

void ConstructDesk(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double TopW = QueryModularScalar(Instance, "TopWidth");
    const double TopD = QueryModularScalar(Instance, "TopDepth");
    const double TopT = QueryModularScalar(Instance, "TopThickness");
    const double Height = QueryModularScalar(Instance, "DeskHeight");
    const double LegS = QueryModularScalar(Instance, "LegSize");

    Rec.Box({ -0.5 * TopW, -0.5 * TopD, Height - TopT }, { TopW, TopD, TopT }, "Top", "Top");
    const double CornerX[2] = { -0.5 * TopW + 0.06, 0.5 * TopW - 0.06 - LegS };
    const double CornerY[2] = { -0.5 * TopD + 0.06, 0.5 * TopD - 0.06 - LegS };
    int LegIndex = 0;
    for (const double CornerYValue : CornerY)
    {
        for (const double CornerXValue : CornerX)
        {
            Rec.Box({ CornerXValue, CornerYValue, 0.0 }, { LegS, LegS, Height - TopT },
                    NumberedCaption("Leg", ++LegIndex), "Legs");
        }
    }

    if (QueryModularBoolean(Instance, "DrawersEnabled"))
    {
        const int    DrawerN  = QueryModularInteger(Instance, "DrawerCount");
        const double FrontT   = QueryModularScalar(Instance, "DrawerFrontThickness");
        const double BankW    = 0.38 * TopW;
        const double BankX    = 0.5 * TopW - 0.06 - BankW;
        const double BankH    = std::min(0.16 * static_cast<double>(DrawerN), Height - TopT - 0.05);
        const double FrontH   = BankH / static_cast<double>(DrawerN);
        Rec.Box({ BankX, -0.5 * TopD + 0.08, Height - TopT - BankH }, { BankW, TopD - 0.16, BankH },
                "Drawer Bank", "Drawers");
        for (int Drawer = 0; Drawer < DrawerN; ++Drawer)
        {
            const double FrontZ = Height - TopT - static_cast<double>(Drawer + 1) * FrontH;
            Rec.Box({ BankX + 0.01, -0.5 * TopD + 0.08 - FrontT, FrontZ + 0.004 }, { BankW - 0.02, FrontT, FrontH - 0.008 },
                    NumberedCaption("Drawer Front", Drawer + 1), "Drawers");
            const std::string HandleKey = Rec.TubeBetween(
                { BankX + 0.5 * BankW - 0.06, -0.5 * TopD + 0.08 - FrontT - 0.03, FrontZ + 0.5 * FrontH },
                { BankX + 0.5 * BankW + 0.06, -0.5 * TopD + 0.08 - FrontT - 0.03, FrontZ + 0.5 * FrontH },
                0.008, "Drawer handle");
            Rec.StyleBody(HandleKey, NumberedCaption("Drawer Handle", Drawer + 1), "Legs");
        }
    }

    if (QueryModularBoolean(Instance, "ModestyPanelEnabled") && Height - TopT - 0.12 > 0.0)
    {
        const double PanelT = QueryModularScalar(Instance, "PanelThickness");
        Rec.Box({ -0.5 * TopW + 0.1, 0.5 * TopD - 0.06 - PanelT, 0.12 }, { TopW - 0.2, PanelT, Height - TopT - 0.12 },
                "Modesty Panel", "Legs");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  CHAIR
//------------------------------------------------------------------------------------------------------------------------

void ConstructChair(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double SeatW = QueryModularScalar(Instance, "SeatWidth");
    const double SeatD = QueryModularScalar(Instance, "SeatDepth");
    const double SeatH = QueryModularScalar(Instance, "SeatHeight");
    const double SeatT = QueryModularScalar(Instance, "SeatThickness");
    const double LegS  = QueryModularScalar(Instance, "LegSize");

    Rec.Box({ -0.5 * SeatW, -0.5 * SeatD, SeatH - SeatT }, { SeatW, SeatD, SeatT }, "Seat", "Seat");
    const double CornerX[2] = { -0.5 * SeatW + 0.03, 0.5 * SeatW - 0.03 - LegS };
    const double CornerY[2] = { -0.5 * SeatD + 0.03, 0.5 * SeatD - 0.03 - LegS };
    int LegIndex = 0;
    for (const double CornerYValue : CornerY)
    {
        for (const double CornerXValue : CornerX)
        {
            Rec.Box({ CornerXValue, CornerYValue, 0.0 }, { LegS, LegS, SeatH - SeatT },
                    NumberedCaption("Leg", ++LegIndex), "Frame");
        }
    }

    if (QueryModularBoolean(Instance, "BackrestEnabled"))
    {
        const double BackH = QueryModularScalar(Instance, "BackHeight");
        const int    Slats = QueryModularInteger(Instance, "BackSlatCount");
        Rec.Box({ -0.5 * SeatW + 0.005, 0.5 * SeatD - 0.045, SeatH - SeatT }, { 0.05, 0.045, BackH + SeatT },
                "Back Post Left", "Frame");
        Rec.Box({ 0.5 * SeatW - 0.055, 0.5 * SeatD - 0.045, SeatH - SeatT }, { 0.05, 0.045, BackH + SeatT },
                "Back Post Right", "Frame");
        Rec.Box({ -0.5 * SeatW + 0.005, 0.5 * SeatD - 0.045, SeatH + BackH - 0.07 }, { SeatW - 0.01, 0.045, 0.07 },
                "Back Top Rail", "Frame");
        for (int Slat = 1; Slat <= Slats; ++Slat)
        {
            const double Z = SeatH + BackH * static_cast<double>(Slat) / static_cast<double>(Slats + 1) - 0.025;
            Rec.Box({ -0.5 * SeatW + 0.005, 0.5 * SeatD - 0.04, Z }, { SeatW - 0.01, 0.035, 0.05 },
                    NumberedCaption("Back Slat", Slat), "Seat");
        }
    }

    if (!QueryModularBoolean(Instance, "ArmrestsEnabled"))
    {
        return;
    }
    const double ArmH = QueryModularScalar(Instance, "ArmHeight");
    for (const double Sign : { -1.0, 1.0 })
    {
        const double CenterX = Sign * (0.5 * SeatW + 0.03);
        const char* SideLabel = Sign < 0.0 ? "Left" : "Right";
        Rec.Box({ CenterX - 0.025, -0.5 * SeatD + 0.02, SeatH + ArmH }, { 0.05, SeatD - 0.04, 0.025 },
                std::string("Armrest ") + SideLabel, "Seat");
        Rec.Box({ CenterX - 0.02, -0.5 * SeatD + 0.045, SeatH }, { 0.04, 0.04, ArmH },
                std::string("Arm Support ") + SideLabel, "Frame");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  BENCH
//------------------------------------------------------------------------------------------------------------------------

void ConstructBench(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double LengthSpan = QueryModularScalar(Instance, "BenchLength");
    const double SeatD      = QueryModularScalar(Instance, "SeatDepth");
    const double SeatH      = QueryModularScalar(Instance, "SeatHeight");
    const double SeatT      = QueryModularScalar(Instance, "SeatThickness");
    const double LegSlabT   = QueryModularScalar(Instance, "LegSlabThickness");

    Rec.Box({ -0.5 * LengthSpan, -0.5 * SeatD, SeatH - SeatT }, { LengthSpan, SeatD, SeatT }, "Seat", "Seat");
    Rec.Box({ -0.5 * LengthSpan + 0.08, -0.5 * SeatD + 0.02, 0.0 }, { LegSlabT, SeatD - 0.04, SeatH - SeatT },
            "Leg Left", "Legs");
    Rec.Box({ 0.5 * LengthSpan - 0.08 - LegSlabT, -0.5 * SeatD + 0.02, 0.0 }, { LegSlabT, SeatD - 0.04, SeatH - SeatT },
            "Leg Right", "Legs");

    if (!QueryModularBoolean(Instance, "BackrestEnabled"))
    {
        return;
    }
    const double BackH = QueryModularScalar(Instance, "BackHeight");
    Rec.Box({ -0.5 * LengthSpan + 0.08, 0.5 * SeatD - 0.05, SeatH - SeatT }, { 0.05, 0.05, BackH + SeatT },
            "Back Post Left", "Legs");
    Rec.Box({ 0.5 * LengthSpan - 0.13, 0.5 * SeatD - 0.05, SeatH - SeatT }, { 0.05, 0.05, BackH + SeatT },
            "Back Post Right", "Legs");
    Rec.Box({ -0.5 * LengthSpan + 0.005, 0.5 * SeatD - 0.05, SeatH + BackH - 0.08 }, { LengthSpan - 0.01, 0.05, 0.08 },
            "Back Rail", "Seat");
    Rec.Box({ -0.5 * LengthSpan + 0.005, 0.5 * SeatD - 0.045, SeatH + 0.45 * BackH - 0.025 },
            { LengthSpan - 0.01, 0.04, 0.05 }, "Back Slat", "Seat");
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  SHELF UNIT
//------------------------------------------------------------------------------------------------------------------------

void ConstructShelfUnit(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Width  = QueryModularScalar(Instance, "ShelfWidth");
    const double Height = QueryModularScalar(Instance, "ShelfHeight");
    const double Depth  = QueryModularScalar(Instance, "ShelfDepth");
    const double BoardT = QueryModularScalar(Instance, "BoardThickness");
    const int    Count  = QueryModularInteger(Instance, "ShelfCount");

    const double Base = QueryModularBoolean(Instance, "PlinthEnabled") ? QueryModularScalar(Instance, "PlinthHeight") : 0.0;
    if (QueryModularBoolean(Instance, "PlinthEnabled"))
    {
        Rec.Box({ -0.5 * Width + 0.02, -0.5 * Depth + 0.02, 0.0 }, { Width - 0.04, Depth - 0.04, Base }, "Plinth", "Boards");
    }
    Rec.Box({ -0.5 * Width, -0.5 * Depth, Base }, { BoardT, Depth, Height - Base }, "Side Left", "Boards");
    Rec.Box({ 0.5 * Width - BoardT, -0.5 * Depth, Base }, { BoardT, Depth, Height - Base }, "Side Right", "Boards");
    for (int Board = 0; Board < Count; ++Board)
    {
        const double Z = Count == 1 ? Base
                                      : Base + (Height - Base - BoardT) * static_cast<double>(Board)
                                             / static_cast<double>(Count - 1);
        Rec.Box({ -0.5 * Width + BoardT, -0.5 * Depth, Z }, { Width - 2.0 * BoardT, Depth, BoardT },
                NumberedCaption("Shelf Board", Board + 1), "Boards");
    }
    if (QueryModularBoolean(Instance, "BackPanelEnabled"))
    {
        const double BackT = QueryModularScalar(Instance, "BackThickness");
        Rec.Box({ -0.5 * Width + BoardT, 0.5 * Depth - BackT, Base }, { Width - 2.0 * BoardT, BackT, Height - Base },
                "Back Panel", "Back");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  STOOL
//------------------------------------------------------------------------------------------------------------------------

void ConstructStool(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double SeatH = QueryModularScalar(Instance, "SeatHeight");
    const double SeatT = QueryModularScalar(Instance, "SeatThickness");
    const double LegR  = QueryModularScalar(Instance, "LegRadius");
    const bool   Round = QueryModularChoice(Instance, "SeatShape") == 0;

    std::vector<std::pair<double, double>> LegCentres {};
    if (Round)
    {
        const double SeatR = QueryModularScalar(Instance, "SeatRadius");
        Rec.VerticalCylinder(0.0, 0.0, SeatH - SeatT, SeatR, SeatT, "Seat", "Seat");
        const int    LegN   = QueryModularInteger(Instance, "LegCount");
        const double RingR  = 0.72 * SeatR;
        for (int Leg = 0; Leg < LegN; ++Leg)
        {
            const double Angle = 2.0 * std::numbers::pi * static_cast<double>(Leg) / static_cast<double>(LegN)
                               + std::numbers::pi / static_cast<double>(LegN);
            LegCentres.push_back({ RingR * std::cos(Angle), RingR * std::sin(Angle) });
        }
    }
    else
    {
        const double SeatW = QueryModularScalar(Instance, "SeatWidth");
        Rec.Box({ -0.5 * SeatW, -0.5 * SeatW, SeatH - SeatT }, { SeatW, SeatW, SeatT }, "Seat", "Seat");
        const double Offset = 0.5 * SeatW - 0.05;
        LegCentres = { { -Offset, -Offset }, { Offset, -Offset }, { Offset, Offset }, { -Offset, Offset } };
    }
    for (std::size_t Leg = 0; Leg < LegCentres.size(); ++Leg)
    {
        Rec.VerticalCylinder(LegCentres[Leg].first, LegCentres[Leg].second, 0.0, LegR, SeatH - SeatT,
                             NumberedCaption("Leg", static_cast<int>(Leg) + 1), "Legs");
    }
    if (!QueryModularBoolean(Instance, "FootringEnabled") || LegCentres.size() < 3u)
    {
        return;
    }
    const double RingZ = QueryModularScalar(Instance, "FootringHeight");
    for (std::size_t Leg = 0; Leg < LegCentres.size(); ++Leg)
    {
        const auto& Start = LegCentres[Leg];
        const auto& End   = LegCentres[(Leg + 1u) % LegCentres.size()];
        const std::string Key = Rec.TubeBetween({ Start.first, Start.second, RingZ }, { End.first, End.second, RingZ },
                                                0.7 * LegR, "Stool footring");
        Rec.StyleBody(Key, NumberedCaption("Footring", static_cast<int>(Leg) + 1), "Legs");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  CRATE
//------------------------------------------------------------------------------------------------------------------------

void ConstructCrate(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Width  = QueryModularScalar(Instance, "CrateWidth");
    const double Depth  = QueryModularScalar(Instance, "CrateDepth");
    const double Height = QueryModularScalar(Instance, "CrateHeight");

    Rec.Box({ -0.5 * Width, -0.5 * Depth, 0.0 }, { Width, Depth, Height }, "Body", "Body");

    if (QueryModularBoolean(Instance, "SlatsEnabled"))
    {
        const int    SlatN  = QueryModularInteger(Instance, "SlatCount");
        const double SlatT  = QueryModularScalar(Instance, "SlatThickness");
        const double BoardH = std::min(0.09, 0.5 * Height / static_cast<double>(SlatN + 1));
        for (int Slat = 0; Slat < SlatN; ++Slat)
        {
            const double CenterZ = Height * static_cast<double>(Slat + 1) / static_cast<double>(SlatN + 1);
            Rec.Box({ -0.5 * Width + 0.005, -0.5 * Depth - SlatT, CenterZ - 0.5 * BoardH },
                    { Width - 0.01, SlatT, BoardH }, NumberedCaption("Slat Front", Slat + 1), "Battens");
            Rec.Box({ -0.5 * Width + 0.005, 0.5 * Depth, CenterZ - 0.5 * BoardH },
                    { Width - 0.01, SlatT, BoardH }, NumberedCaption("Slat Back", Slat + 1), "Battens");
            Rec.Box({ -0.5 * Width - SlatT, -0.5 * Depth + 0.005, CenterZ - 0.5 * BoardH },
                    { SlatT, Depth - 0.01, BoardH }, NumberedCaption("Slat Left", Slat + 1), "Battens");
            Rec.Box({ 0.5 * Width, -0.5 * Depth + 0.005, CenterZ - 0.5 * BoardH },
                    { SlatT, Depth - 0.01, BoardH }, NumberedCaption("Slat Right", Slat + 1), "Battens");
        }
    }

    if (QueryModularBoolean(Instance, "CornerBattensEnabled"))
    {
        const double BattenS = QueryModularScalar(Instance, "BattenSize");
        int BattenIndex = 0;
        for (const double CornerY : { -0.5 * Depth, 0.5 * Depth })
        {
            for (const double CornerX : { -0.5 * Width, 0.5 * Width })
            {
                Rec.Box({ CornerX - 0.5 * BattenS, CornerY - 0.5 * BattenS, 0.0 }, { BattenS, BattenS, Height },
                        NumberedCaption("Corner Batten", ++BattenIndex), "Battens");
            }
        }
    }

    if (QueryModularBoolean(Instance, "LidEnabled"))
    {
        const double Overhang = QueryModularScalar(Instance, "LidOverhang");
        Rec.Box({ -0.5 * Width - Overhang, -0.5 * Depth - Overhang, Height },
                { Width + 2.0 * Overhang, Depth + 2.0 * Overhang, QueryModularScalar(Instance, "LidThickness") },
                "Lid", "Lid");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  BARREL
//------------------------------------------------------------------------------------------------------------------------

void ConstructBarrel(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Height = QueryModularScalar(Instance, "BarrelHeight");
    const double Radius = QueryModularScalar(Instance, "BarrelRadius");
    const double Bulge  = QueryModularScalar(Instance, "BulgeAmount");
    const double BaseF  = QueryModularScalar(Instance, "BaseRadiusFactor");

    const auto RadiusAt = [&](double Fraction) -> double
    {
        const double Taper = BaseF + (1.0 - BaseF) * std::pow(std::sin(std::numbers::pi * Fraction), 0.7);
        return Radius * Taper * (1.0 + Bulge * 4.0 * Fraction * (1.0 - Fraction));
    };

    std::vector<Vector2> Contour {};
    Contour.push_back({ 0.0, 0.0 });
    constexpr int SampleCount = 8;
    for (int Sample = 0; Sample <= SampleCount; ++Sample)
    {
        const double Fraction = static_cast<double>(Sample) / static_cast<double>(SampleCount);
        Contour.push_back({ RadiusAt(Fraction), Fraction * Height });
    }
    Contour.push_back({ 0.0, Height });
    const std::string BodyKey = Rec.RevolveMeridian(
        ConstructBasisXZ({ 0.0, 0.0, 0.0 }), Contour, 2.0 * std::numbers::pi,
        FeatureCombination::Separate, {}, "Barrel staves");
    Rec.StyleBody(BodyKey, "Staves", "Staves");

    const int    HoopN = QueryModularInteger(Instance, "HoopCount");
    const double HoopW = QueryModularScalar(Instance, "HoopWidth");
    for (int Hoop = 0; Hoop < HoopN; ++Hoop)
    {
        const double Fraction = static_cast<double>(Hoop + 1) / static_cast<double>(HoopN + 1);
        Rec.VerticalCylinder(0.0, 0.0, Fraction * Height - 0.5 * HoopW, RadiusAt(Fraction) + 0.006, HoopW,
                             NumberedCaption("Hoop", Hoop + 1), "Hoops");
    }

    if (QueryModularBoolean(Instance, "LidEnabled"))
    {
        const double LidT = QueryModularScalar(Instance, "LidThickness");
        Rec.VerticalCylinder(0.0, 0.0, Height, 0.99 * RadiusAt(1.0), LidT, "Lid", "Lid");
        Rec.VerticalCylinder(0.0, 0.0, Height + LidT, 0.035, 0.04, "Lid Knob", "Hoops");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  LAMP POST
//------------------------------------------------------------------------------------------------------------------------

void ConstructLampPost(ModularBuildRecorder& Rec, const ModularPropInstance& Instance)
{
    const double Height   = QueryModularScalar(Instance, "PostHeight");
    const double PoleR    = QueryModularScalar(Instance, "PoleRadius");
    const double BaseR    = QueryModularScalar(Instance, "BaseRadius");
    const double BaseH    = QueryModularScalar(Instance, "BaseHeight");

    const std::vector<Vector2> BaseProfile {
        { 0.0, 0.0 },
        { BaseR, 0.0 },
        { 1.7 * PoleR, 0.75 * BaseH },
        { 1.3 * PoleR, BaseH },
        { 0.0, BaseH },
    };
    const std::string BaseKey = Rec.RevolveMeridian(
        ConstructBasisXZ({ 0.0, 0.0, 0.0 }), BaseProfile, 2.0 * std::numbers::pi,
        FeatureCombination::Separate, {}, "Lamp post base");
    Rec.StyleBody(BaseKey, "Base", "Post");
    Rec.VerticalCylinder(0.0, 0.0, 0.5 * BaseH, PoleR, Height - 0.5 * BaseH, "Pole", "Post");
    Rec.VerticalCylinder(0.0, 0.0, Height - 0.03, 1.5 * PoleR, 0.06, "Finial Cap", "Cap");

    const bool   ArmEnabled = QueryModularBoolean(Instance, "ArmEnabled");
    const double ArmLength  = ArmEnabled ? QueryModularScalar(Instance, "ArmLength") : 0.0;
    double HeadTopZ = Height + 0.03;
    double HeadX    = 0.0;
    if (ArmEnabled)
    {
        const double ArmRise = QueryModularScalar(Instance, "ArmRise");
        const double Drop    = QueryModularBoolean(Instance, "HeadEnabled") ? QueryModularScalar(Instance, "HeadDrop") : 0.12;
        const Vector3 ArmStart { 0.0, 0.0, Height - 0.18 };
        const Vector3 ArmEnd   { ArmLength, 0.0, Height - 0.18 + ArmRise };
        const std::string ArmKey = Rec.TubeBetween(ArmStart, ArmEnd, 0.65 * PoleR, "Lamp arm");
        Rec.StyleBody(ArmKey, "Arm", "Post");
        const std::string DropKey = Rec.TubeBetween(ArmEnd, { ArmLength, 0.0, ArmEnd.Z - Drop }, 0.5 * PoleR, "Lamp drop");
        Rec.StyleBody(DropKey, "Arm Drop", "Post");
        HeadTopZ = ArmEnd.Z - Drop;
        HeadX    = ArmLength;
    }

    if (!QueryModularBoolean(Instance, "HeadEnabled"))
    {
        return;
    }
    const double HeadS = QueryModularScalar(Instance, "HeadSize");
    Rec.Box({ HeadX - 0.5 * HeadS, -0.5 * HeadS, HeadTopZ - HeadS }, { HeadS, HeadS, HeadS }, "Lamp Glass", "LampGlass");
    const std::vector<Vector2> CapProfile {
        { 0.0, 0.0 },
        { 0.78 * HeadS, 0.0 },
        { 0.0, 0.45 * HeadS },
    };
    const std::string CapKey = Rec.RevolveMeridian(
        ConstructBasisXZ({ HeadX, 0.0, HeadTopZ }), CapProfile, 2.0 * std::numbers::pi,
        FeatureCombination::Separate, {}, "Lamp cap");
    Rec.StyleBody(CapKey, "Lamp Cap", "Cap");
    Rec.VerticalCylinder(HeadX, 0.0, HeadTopZ - HeadS - 0.035, 0.03, 0.035, "Lamp Finial", "Cap");
}
} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                  PUBLIC BUILD ENTRY POINT
//------------------------------------------------------------------------------------------------------------------------

SketcherDocument ConstructModularPropDocument(const ModularPropInstance& Instance, std::string& OutFailureDiagnostic)
{
    OutFailureDiagnostic.clear();
    ModularPropInstance Validated = Instance;
    std::string ValidationDiagnostic {};
    if (!ValidateModularPropInstance(Validated, ValidationDiagnostic))
    {
        OutFailureDiagnostic = ValidationDiagnostic;
        return CreateSketcherDocument("Untitled");
    }
    const ModularPropDescriptor& Descriptor = RetrieveModularPropDescriptor(Validated.Ordinal);
    SketcherDocument Document = CreateSketcherDocument(
        Validated.Name.empty() ? std::string(Descriptor.Caption) : Validated.Name);

    ModularBuildRecorder Rec { Document, OutFailureDiagnostic, Descriptor };
    switch (Validated.Ordinal)
    {
        case ModularPropOrdinal::Stair:        ConstructStair(Rec, Validated);        break;
        case ModularPropOrdinal::Ladder:       ConstructLadder(Rec, Validated);       break;
        case ModularPropOrdinal::Ramp:         ConstructRamp(Rec, Validated);         break;
        case ModularPropOrdinal::DoorUnit:     ConstructDoorUnit(Rec, Validated);     break;
        case ModularPropOrdinal::WindowUnit:   ConstructWindowUnit(Rec, Validated);   break;
        case ModularPropOrdinal::BarrierPanel: ConstructBarrierPanel(Rec, Validated); break;
        case ModularPropOrdinal::PlatformDeck: ConstructPlatformDeck(Rec, Validated); break;
        case ModularPropOrdinal::Walkway:      ConstructWalkway(Rec, Validated);      break;
        case ModularPropOrdinal::Desk:         ConstructDesk(Rec, Validated);         break;
        case ModularPropOrdinal::Chair:        ConstructChair(Rec, Validated);        break;
        case ModularPropOrdinal::Bench:        ConstructBench(Rec, Validated);        break;
        case ModularPropOrdinal::ShelfUnit:    ConstructShelfUnit(Rec, Validated);    break;
        case ModularPropOrdinal::Stool:        ConstructStool(Rec, Validated);        break;
        case ModularPropOrdinal::Crate:        ConstructCrate(Rec, Validated);        break;
        case ModularPropOrdinal::Barrel:       ConstructBarrel(Rec, Validated);       break;
        case ModularPropOrdinal::LampPost:     ConstructLampPost(Rec, Validated);     break;
        case ModularPropOrdinal::Count:
            OutFailureDiagnostic = "Invalid ModularPropOrdinal::Count";
            break;
    }

    if (OutFailureDiagnostic.empty())
    {
        if (!Document.Summary.PresentCondition || Document.Summary.Bodies.empty())
        {
            OutFailureDiagnostic = std::string(Descriptor.Identifier) + ": document produced zero solid bodies";
        }
        else if (!Document.Summary.SoundCondition)
        {
            for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
            {
                if (!Body.SoundCondition)
                {
                    OutFailureDiagnostic = std::string(Descriptor.Identifier) + ": body " + Body.Caption +
                                           " (" + Body.Key + ") failed manifold B-rep audit";
                    break;
                }
            }
        }
    }
    return Document;
}

} // namespace Frontier::Workspaces::Sketcher
