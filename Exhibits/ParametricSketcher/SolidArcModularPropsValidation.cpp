/*============================================================================================================================================
                                                SOLIDARCMODULARPROPSVALIDATION.CPP
============================================================================================================================================*/

// 🧩 CPU validation of the SolidArc modular prop library: builds every prop at defaults and with each
//    boolean flipped, round-trips parameter readings through [ModularComponent] TOML and .solidarc files

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularProps.h"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <string>

namespace
{

using namespace Frontier::Workspaces::Sketcher;

int FailureCount = 0;

bool VerifyCondition(bool Condition, const std::string& Label)
{
    if (!Condition)
    {
        std::fprintf(stderr, "[SolidArcModularPropsValidation] FAILED: %s\n", Label.c_str());
        ++FailureCount;
    }
    return Condition;
}

bool ReadingsMatch(const ModularPropInstance& Left, const ModularPropInstance& Right)
{
    if (Left.Ordinal != Right.Ordinal || Left.Scalars.size() != Right.Scalars.size() ||
        Left.Integers.size() != Right.Integers.size() || Left.Booleans.size() != Right.Booleans.size() ||
        Left.Choices.size() != Right.Choices.size() || Left.Colours.size() != Right.Colours.size())
    {
        return false;
    }
    for (const auto& [Key, Reading] : Left.Scalars)
    {
        const auto Found = Right.Scalars.find(Key);
        if (Found == Right.Scalars.end() || std::abs(Found->second - Reading) > 1.0e-9)
        {
            return false;
        }
    }
    return Left.Integers == Right.Integers && Left.Booleans == Right.Booleans &&
           Left.Choices == Right.Choices && Left.Colours == Right.Colours;
}

bool BuildIsSound(const ModularPropInstance& Instance, const std::string& Label, SketcherDocument* OutDocument = nullptr)
{
    std::string Diagnostic {};
    SketcherDocument Document = ConstructModularPropDocument(Instance, Diagnostic);
    const bool Sound = VerifyCondition(Diagnostic.empty(), Label + " builds without refusal (" + Diagnostic + ")") &&
                       VerifyCondition(Document.Summary.PresentCondition && Document.Summary.SoundCondition,
                                       Label + " audits manifold sound");
    if (Sound && OutDocument != nullptr)
    {
        *OutDocument = std::move(Document);
    }
    return Sound;
}

int CountBodiesWithCaptionPrefix(const SketcherDocument& Document, const std::string& Prefix)
{
    int Count = 0;
    for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
    {
        if (Body.Caption.rfind(Prefix, 0) == 0)
        {
            ++Count;
        }
    }
    return Count;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENTRY POINT
//------------------------------------------------------------------------------------------------------------------------

int main()
{
    const std::filesystem::path RepoRoot     = FRONTIER_REPO_ROOT_DIR;
    const std::filesystem::path ContainerDir = RepoRoot / "Content/SolidArc/ModularProps";
    std::filesystem::create_directories(ContainerDir);

    const auto& Descriptors = QueryModularPropDescriptors();
    uint32_t ValidatedCount = 0u;

    for (const ModularPropDescriptor& Descriptor : Descriptors)
    {
        const std::string Label(Descriptor.Identifier);
        const ModularPropInstance Instance = ConstructDefaultModularPropInstance(Descriptor.Ordinal);

        // [ModularComponent] TOML text round-trips every reading.
        const std::string TomlText = EncodeModularComponentToml(Instance);
        ModularPropInstance TomlRoundTripped {};
        std::string DecodeDiag {};
        VerifyCondition(DecodeModularComponentToml(TomlText, TomlRoundTripped, DecodeDiag),
                        Label + " TOML section decodes (" + DecodeDiag + ")");
        VerifyCondition(ReadingsMatch(Instance, TomlRoundTripped), Label + " TOML readings round-trip");

        // Default build is a sound manifold document.
        SketcherDocument Document {};
        BuildIsSound(Instance, Label + " default", &Document);

        // Every boolean flip builds sound: conditional parts appear and disappear cleanly.
        for (const ModularParameterDescriptor& Parameter : Descriptor.Parameters)
        {
            if (Parameter.Category != ModularParameterCategory::Boolean)
            {
                continue;
            }
            ModularPropInstance Flipped = Instance;
            AssignModularBoolean(Flipped, Parameter.Key, !QueryModularBoolean(Instance, Parameter.Key));
            BuildIsSound(Flipped, Label + " with " + std::string(Parameter.Key) + " flipped");
        }

        // The default document saves as .solidarc and its readings load back.
        const std::filesystem::path ContainerPath = ContainerDir / std::string(Descriptor.ContainerFilename);
        std::string SaveDiag {};
        VerifyCondition(SaveModularPropDocument(Document, Instance, ContainerPath, SaveDiag),
                        Label + " saves .solidarc (" + SaveDiag + ")");
        ModularPropInstance Loaded {};
        std::string LoadDiag {};
        VerifyCondition(LoadModularPropInstanceFromSolidArc(ContainerPath, Loaded, LoadDiag),
                        Label + " .solidarc readings load back (" + LoadDiag + ")");
        VerifyCondition(ReadingsMatch(Instance, Loaded), Label + " .solidarc readings round-trip");

        ++ValidatedCount;
        std::printf("[SolidArcModularPropsValidation] %s OK (%zu bodies, %zu steps)\n",
                    Label.c_str(), Document.Summary.Bodies.size(), Document.Tree.Steps.size());
    }

    // Stair specifics: step count drives tread bodies, the railing boolean gates its parts, solid profile is one body.
    {
        ModularPropInstance StairInstance = ConstructDefaultModularPropInstance(ModularPropOrdinal::Stair);
        AssignModularInteger(StairInstance, "StepCount", 5);
        SketcherDocument StairDocument {};
        if (BuildIsSound(StairInstance, "Stair 5-step open flight", &StairDocument))
        {
            VerifyCondition(CountBodiesWithCaptionPrefix(StairDocument, "Tread ") == 5,
                            "Stair open flight authors one tread body per step");
            VerifyCondition(CountBodiesWithCaptionPrefix(StairDocument, "Handrail") == 2,
                            "Stair railing on both sides authors two handrails");
        }

        AssignModularBoolean(StairInstance, "RailingEnabled", false);
        SketcherDocument NoRailDocument {};
        if (BuildIsSound(StairInstance, "Stair without railing", &NoRailDocument))
        {
            VerifyCondition(CountBodiesWithCaptionPrefix(NoRailDocument, "Handrail") == 0 &&
                                CountBodiesWithCaptionPrefix(NoRailDocument, "Baluster") == 0,
                            "Stair railing off removes handrails and balusters");
        }

        AssignModularBoolean(StairInstance, "RailingEnabled", true);
        AssignModularBoolean(StairInstance, "SolidProfileEnabled", true);
        SketcherDocument SolidDocument {};
        if (BuildIsSound(StairInstance, "Stair solid profile", &SolidDocument))
        {
            VerifyCondition(CountBodiesWithCaptionPrefix(SolidDocument, "Stair Flight") == 1 &&
                                CountBodiesWithCaptionPrefix(SolidDocument, "Tread ") == 0,
                            "Stair solid profile is a single flight body");
        }

        // Conditional visibility: rail controls hide while the railing boolean is off.
        const ModularPropDescriptor& StairDescriptor = RetrieveModularPropDescriptor(ModularPropOrdinal::Stair);
        const ModularParameterDescriptor* RailHeightParam = nullptr;
        for (const ModularParameterDescriptor& Parameter : StairDescriptor.Parameters)
        {
            if (Parameter.Key == "RailHeight")
            {
                RailHeightParam = &Parameter;
            }
        }
        VerifyCondition(RailHeightParam != nullptr, "Stair descriptor carries RailHeight");
        if (RailHeightParam != nullptr)
        {
            ModularPropInstance RailOff = ConstructDefaultModularPropInstance(ModularPropOrdinal::Stair);
            AssignModularBoolean(RailOff, "RailingEnabled", false);
            VerifyCondition(!QueryModularParameterVisible(*RailHeightParam, RailOff),
                            "RailHeight hides while RailingEnabled is off");
            AssignModularBoolean(RailOff, "RailingEnabled", true);
            VerifyCondition(QueryModularParameterVisible(*RailHeightParam, RailOff),
                            "RailHeight shows while RailingEnabled is on");
        }

        // Clamping: out-of-range assignments land on the descriptor bounds.
        ModularPropInstance Clamped = ConstructDefaultModularPropInstance(ModularPropOrdinal::Stair);
        AssignModularInteger(Clamped, "StepCount", 999);
        AssignModularScalar(Clamped, "StepWidth", 99.0);
        VerifyCondition(QueryModularInteger(Clamped, "StepCount") == 40, "StepCount clamps to its maximum");
        VerifyCondition(std::abs(QueryModularScalar(Clamped, "StepWidth") - 3.0) < 1.0e-12,
                        "StepWidth clamps to its maximum");
    }

    if (FailureCount > 0)
    {
        std::fprintf(stderr, "[SolidArcModularPropsValidation] %d check(s) failed.\n", FailureCount);
        return 1;
    }
    std::printf("[SolidArcModularPropsValidation] ALL %u MODULAR PROPS VALIDATED.\n", ValidatedCount);
    return 0;
}
