/*============================================================================================================================================
                                                   SOLIDARCMODULARCOMPONENT.CPP
============================================================================================================================================*/
// 🧩 Implementation of SolidArc modular parametric components: typed controls, boolean-gated sub-controls, colour channels, and B-rep builders

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/GeometrySpace/Parametric/Exchange/SolidArcFieldCompiler.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocument.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"

#include <algorithm>
#include <cmath>
#include <mutex>
#include <numbers>
#include <unordered_map>
#include <utility>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace Frontier::GeometrySpace::Parametric;

//------------------------------------------------------------------------------------------------------------------------
//                                             GEOMETRY CONSTRUCTION PRIMITIVES
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] OrthonormalBasis ConstructPlaneXY(Vector3 Origin) noexcept
{
    return { Origin, { 1.0, 0.0, 0.0 }, { 0.0, 1.0, 0.0 }, { 0.0, 0.0, 1.0 } };
}

[[nodiscard]] OrthonormalBasis ConstructPlaneYZ(Vector3 Origin) noexcept
{
    return { Origin, { 0.0, 1.0, 0.0 }, { 0.0, 0.0, 1.0 }, { 1.0, 0.0, 0.0 } };
}

[[nodiscard]] OrthonormalBasis ConstructPlaneNormalToSegment(Vector3 StartPt, Vector3 EndPt) noexcept
{
    const Vector3 Delta = EndPt - StartPt;
    const double  Len   = Length(Delta);
    const Vector3 ZAxis = (Len > 1.0e-7) ? (Delta * (1.0 / Len)) : Vector3{ 0.0, 0.0, 1.0 };
    const Vector3 Ref   = (std::abs(ZAxis.Z) < 0.92) ? Vector3{ 0.0, 0.0, 1.0 } : Vector3{ 1.0, 0.0, 0.0 };
    const Vector3 XAxis = Normalize(Cross(Ref, ZAxis));
    const Vector3 YAxis = Normalize(Cross(ZAxis, XAxis));
    return { StartPt, XAxis, YAxis, ZAxis };
}

struct ModularSolidRecorder
{
    SketcherDocument& Document;
    std::string&      Diagnostic;
    bool              HealthyCondition = true;

    bool Record(const SketcherCommandOutcome& Outcome, const char* Label)
    {
        if (!HealthyCondition) return false;
        if (!Outcome.AcceptedCondition)
        {
            HealthyCondition = false;
            Diagnostic       = std::string(Label) + ": " + Outcome.Refusal;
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

    [[nodiscard]] FeatureCombination ResolveSeparateCombination() const noexcept
    {
        const bool AnySolid = std::any_of(
            Document.Summary.Bodies.begin(),
            Document.Summary.Bodies.end(),
            [](const SketcherBodyFigures& Entry) { return !Entry.SheetCondition; });
        return AnySolid ? FeatureCombination::Separate : FeatureCombination::New;
    }

    void StyleBody(const std::string& BodyKey, const std::string& CaptionText, const std::string& MatcapName)
    {
        if (!HealthyCondition || BodyKey.empty()) return;
        Document.Captions[BodyKey] = CaptionText;
        for (SketcherBodyFigures& Entry : Document.Summary.Bodies)
        {
            if (Entry.Key == BodyKey) Entry.Caption = CaptionText;
        }
        Document.Selection        = {};
        Document.Selection.Bodies = { BodyKey };
        const SketcherCommandOutcome Out = AssignSketcherMatcap(Document, MatcapName);
        if (!Out.AcceptedCondition && Out.Refusal.find("already shows") == std::string::npos)
        {
            HealthyCondition = false;
            Diagnostic       = "AssignSketcherMatcap(" + CaptionText + ", " + MatcapName + "): " + Out.Refusal;
        }
        Document.Selection = {};
    }

    std::string ExtrudeBox(
        const OrthonormalBasis& Plane,
        double                  CenterU,
        double                  CenterV,
        double                  SpanU,
        double                  SpanV,
        double                  CornerRadius,
        double                  Distance,
        const std::string&      CaptionText,
        const std::string&      MatcapName)
    {
        if (!HealthyCondition || SpanU <= 1.0e-5 || SpanV <= 1.0e-5 || std::abs(Distance) <= 1.0e-5) return {};

        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Rectangle;
        Req.PlaneCondition  = true;
        Req.Plane           = Plane;
        Req.CentreCondition = true;
        Req.FillCondition   = true;
        Req.Points          = {
            { CenterU, CenterV },
            { CenterU + 0.5 * SpanU, CenterV + 0.5 * SpanV },
        };
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        if (CornerRadius > 1.0e-4)
        {
            const double SafeRad = std::min(CornerRadius, 0.42 * std::min(SpanU, SpanV));
            if (SafeRad > 1.0e-4)
            {
                SketcherCornerRequest Corner {};
                Corner.Sketches = { SketchLabel };
                Corner.Size     = SafeRad;
                Corner.Shape    = SketchCornerShape::Fillet;
                if (!Record(CutSketcherSketchCorners(Document, Corner), CaptionText.c_str())) return {};
            }
        }

        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, Distance, ResolveSeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    std::string ExtrudePolygon(
        const OrthonormalBasis&     Plane,
        const std::vector<Vector2>& LoopPoints,
        double                      Distance,
        const std::string&          CaptionText,
        const std::string&          MatcapName)
    {
        if (!HealthyCondition || LoopPoints.size() < 3u || std::abs(Distance) <= 1.0e-5) return {};

        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Line;
        Req.PlaneCondition  = true;
        Req.Plane           = Plane;
        Req.ClosedCondition = true;
        Req.FillCondition   = true;
        Req.Points          = LoopPoints;
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, Distance, ResolveSeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    std::string ExtrudeCylinderSegment(
        Vector3            StartPt,
        Vector3            EndPt,
        double             Radius,
        const std::string& CaptionText,
        const std::string& MatcapName)
    {
        const double SegLen = Length(EndPt - StartPt);
        if (!HealthyCondition || SegLen <= 1.0e-4 || Radius <= 1.0e-4) return {};

        const OrthonormalBasis Plane = ConstructPlaneNormalToSegment(StartPt, EndPt);
        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Circle;
        Req.PlaneCondition  = true;
        Req.Plane           = Plane;
        Req.CentreCondition = true;
        Req.FillCondition   = true;
        Req.Points          = { { 0.0, 0.0 }, { Radius, 0.0 } };
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, SegLen, ResolveSeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }
};

void RegisterColourChannelsIntoAppearance(
    SketcherDocument&                 Document,
    const ModularComponentDefinition& Definition)
{
    for (const ModularColourChannel& Channel : Definition.ColourChannels)
    {
        const std::string MatcapName = ModularColourMatcapName(Channel.Key);
        auto Existing = std::find_if(
            Document.Appearance.ColourChannels.begin(),
            Document.Appearance.ColourChannels.end(),
            [&](const SketcherColourChannel& Entry) { return Entry.Name == MatcapName; });

        SketcherColourChannel Swatch {};
        Swatch.Name      = MatcapName;
        Swatch.Label     = Channel.Label.empty() ? Channel.Key : Channel.Label;
        Swatch.Rgb       = Channel.Rgb;
        Swatch.Roughness = Channel.Roughness;
        Swatch.Metallic  = Channel.Metallic;
        Swatch.Finish    = Channel.Finish;

        if (Existing != Document.Appearance.ColourChannels.end())
        {
            *Existing = std::move(Swatch);
        }
        else
        {
            Document.Appearance.ColourChannels.push_back(std::move(Swatch));
        }
    }
}

void MirrorModularControlsToParameters(
    SketcherDocument&                 Document,
    const ModularComponentDefinition& Definition)
{
    for (const ModularControlDefinition& Control : Definition.Controls)
    {
        const double NumericVal = (Control.Kind == ModularControlKind::Toggle)
            ? (Control.ToggleEnabled ? 1.0 : 0.0)
            : Control.NumericReading;
        const double LowVal  = (Control.Kind == ModularControlKind::Toggle) ? 0.0 : Control.LowLimit;
        const double HighVal = (Control.Kind == ModularControlKind::Toggle) ? 1.0 : Control.HighLimit;

        auto Found = std::find_if(
            Document.Tree.Parameters.begin(),
            Document.Tree.Parameters.end(),
            [&](const FeatureParameter& Param) { return Param.Name == Control.Key; });
        if (Found != Document.Tree.Parameters.end())
        {
            Found->Value       = NumericVal;
            Found->Low         = LowVal;
            Found->High        = HighVal;
            Found->Description = Control.Label;
        }
        else
        {
            Document.Tree.Parameters.push_back({ Control.Key, NumericVal, LowVal, HighVal, Control.Label });
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                           BUILT-IN ARCHITECTURAL BUILDERS
//------------------------------------------------------------------------------------------------------------------------

bool BuildModularStaircase(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)
{
    const double StepLength        = std::clamp(QueryModularScalar(Definition, "StepLength", 0.30), 0.18, 0.60);
    const double StepWidth         = std::clamp(QueryModularScalar(Definition, "StepWidth", 1.20), 0.60, 3.20);
    const double StepThickness     = std::clamp(QueryModularScalar(Definition, "StepThickness", 0.055), 0.025, 0.16);
    const int    StepCount         = std::clamp(QueryModularInteger(Definition, "StepCount", 10), 2, 24);
    const double RiserHeight       = std::clamp(QueryModularScalar(Definition, "RiserHeight", 0.19), 0.12, 0.28);

    const bool   StringersEnabled  = QueryModularToggle(Definition, "StringersEnabled", true);
    const double StringerThickness = std::clamp(QueryModularScalar(Definition, "StringerThickness", 0.050), 0.020, 0.12);
    const double StringerDepth     = std::clamp(QueryModularScalar(Definition, "StringerDepth", 0.22), 0.10, 0.40);

    const bool   LandingEnabled    = QueryModularToggle(Definition, "LandingEnabled", true);
    const double LandingDepth      = std::clamp(QueryModularScalar(Definition, "LandingDepth", 0.95), 0.50, 2.50);

    const bool   RailingEnabled    = QueryModularToggle(Definition, "RailingEnabled", true);
    const int    RailingSide       = std::clamp(QueryModularChoice(Definition, "RailingSide", 0), 0, 2); // 0=Both, 1=Left, 2=Right
    const double RailingHeight     = std::clamp(QueryModularScalar(Definition, "RailingHeight", 0.96), 0.70, 1.35);
    const double HandrailRadius    = std::clamp(QueryModularScalar(Definition, "HandrailRadius", 0.024), 0.012, 0.045);
    const double PostRadius        = std::clamp(QueryModularScalar(Definition, "PostRadius", 0.018), 0.010, 0.040);
    const bool   MidRailEnabled    = QueryModularToggle(Definition, "MidRailEnabled", true);
    const int    MidRailCount      = std::clamp(QueryModularInteger(Definition, "MidRailCount", 2), 1, 3);

    OutDocument                  = CreateSketcherDocument(Definition.DisplayTitle.empty() ? "ModularStaircase" : Definition.DisplayTitle);
    OutDocument.Tree.Description = "Parametric SolidArc Modular Staircase (B-rep treads, stringers, landing, conditional railing, colour channels)";
    OutDocument.ModularComponent = Definition;
    OutDocument.ModularComponent.ActiveCondition = true;
    RegisterColourChannelsIntoAppearance(OutDocument, OutDocument.ModularComponent);

    const std::string TreadMat    = ModularColourMatcapName("TreadColour");
    const std::string StringerMat = ModularColourMatcapName("StringerColour");
    const std::string RailingMat  = ModularColourMatcapName("RailingColour");

    ModularSolidRecorder Rec { OutDocument, OutDiagnostic };
    const double HalfWidth   = 0.5 * StepWidth;
    const double TotalRun    = static_cast<double>(StepCount) * StepLength;
    const double TotalRise   = static_cast<double>(StepCount) * RiserHeight;
    const double Nosing      = std::min(0.025, 0.09 * StepLength);
    const double TreadDepth  = StepLength + Nosing;

    // 1. Individual rounded-nosing B-rep treads ascending along +Y
    for (int StepIdx = 0; StepIdx < StepCount; ++StepIdx)
    {
        const double TopZ    = static_cast<double>(StepIdx + 1) * RiserHeight;
        const double BottomZ = TopZ - StepThickness;
        const double FrontY  = static_cast<double>(StepIdx) * StepLength - Nosing;
        const double CenterY = FrontY + 0.5 * TreadDepth;
        const std::string Cap = "Tread_" + std::to_string(StepIdx + 1);
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, BottomZ }),
            0.0, CenterY, StepWidth, TreadDepth,
            0.008, StepThickness, Cap, TreadMat);
    }

    // 2. Optional top landing deck flush with the final tread
    if (LandingEnabled)
    {
        const double BottomZ = TotalRise - StepThickness;
        const double CenterY = TotalRun + 0.5 * LandingDepth;
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, BottomZ }),
            0.0, CenterY, StepWidth, LandingDepth,
            0.008, StepThickness, "TopLanding", TreadMat);
    }

    // 3. Optional twin structural steel side stringers following the exact stair pitch
    if (StringersEnabled)
    {
        const double SlopeLen = std::hypot(TotalRun, TotalRise);
        const double CosA     = TotalRun / std::max(SlopeLen, 1.0e-6);
        const double SinA     = TotalRise / std::max(SlopeLen, 1.0e-6);
        const double PerpY    = SinA * StringerDepth;
        const double PerpZ    = -CosA * StringerDepth;

        // Top rail line sits cleanly under tread nosings; bottom beam line runs parallel down to Z = 0
        const double TopStartY = 0.0;
        const double TopStartZ = std::max(0.04, RiserHeight - StepThickness);
        const double TopEndY   = TotalRun;
        const double TopEndZ   = TotalRise;
        const double LandingEndY = LandingEnabled ? (TotalRun + LandingDepth) : (TotalRun + 0.04);

        const double FootY = std::max(0.0, TopStartY + PerpY + (0.0 - (TopStartZ + PerpZ)) * (CosA / std::max(SinA, 0.05)));

        std::vector<Vector2> StringerLoop = {
            { TopStartY, 0.0 },
            { TopStartY, TopStartZ },
            { TopEndY, TopEndZ - StepThickness },
            { LandingEndY, TopEndZ - StepThickness },
            { LandingEndY, std::max(0.05, TopEndZ - StepThickness - StringerDepth * 0.88) },
            { TopEndY + PerpY * 0.35, std::max(0.05, TopEndZ - StepThickness - StringerDepth) },
            { std::max(TopStartY + 0.08, FootY), 0.0 },
        };

        for (int SideIdx = 0; SideIdx < 2; ++SideIdx)
        {
            const double SideSign = (SideIdx == 0) ? -1.0 : 1.0;
            const double PlaneX   = (SideSign < 0.0)
                ? (-HalfWidth - StringerThickness - 0.002)
                : (HalfWidth + 0.002);
            const std::string Name = (SideSign < 0.0) ? "Stringer_Left" : "Stringer_Right";
            (void)Rec.ExtrudePolygon(
                ConstructPlaneYZ({ PlaneX, 0.0, 0.0 }),
                StringerLoop, StringerThickness, Name, StringerMat);

            // Ground anchor plate at Z = 0
            const double PlateX = SideSign * (HalfWidth + 0.5 * StringerThickness + 0.002);
            (void)Rec.ExtrudeBox(
                ConstructPlaneXY({ 0.0, 0.0, 0.0 }),
                PlateX, 0.5 * std::max(0.18, FootY), StringerThickness + 0.06, std::max(0.18, FootY),
                0.006, 0.016, std::string("StringerFoot_") + (SideSign < 0.0 ? "Left" : "Right"), StringerMat);

            // Structural steel landing support column down to Z = 0 when top landing is active
            if (LandingEnabled)
            {
                const double ColW = std::max(0.065, StringerThickness * 1.45);
                const double ColY = LandingEndY - 0.5 * ColW - 0.02;
                const double ColH = std::max(0.10, TopEndZ - StepThickness - StringerDepth * 0.85);
                (void)Rec.ExtrudeBox(
                    ConstructPlaneXY({ 0.0, 0.0, 0.016 }),
                    PlateX, ColY, ColW, ColW, 0.005, ColH,
                    std::string("StringerLandingColumn_") + (SideSign < 0.0 ? "Left" : "Right"), StringerMat);
                (void)Rec.ExtrudeBox(
                    ConstructPlaneXY({ 0.0, 0.0, 0.0 }),
                    PlateX, ColY, ColW + 0.07, ColW + 0.07, 0.006, 0.016,
                    std::string("StringerLandingBasePlate_") + (SideSign < 0.0 ? "Left" : "Right"), StringerMat);
            }
        }
    }

    // 4. Conditional Railing System (controlled strictly by RailingEnabled + dependent controls!)
    if (RailingEnabled)
    {
        const bool BuildLeft  = (RailingSide == 0 || RailingSide == 1);
        const bool BuildRight = (RailingSide == 0 || RailingSide == 2);
        const double RailOffsetX = HalfWidth + (StringersEnabled ? (0.5 * StringerThickness + 0.002) : (-PostRadius - 0.02));

        const auto BuildRailingSide = [&](double SideSign, const char* SideTag)
        {
            const double Rx = SideSign * RailOffsetX;
            const double StartY = 0.5 * StepLength;
            const double StartBaseZ = RiserHeight;
            const double EndY = TotalRun - 0.25 * StepLength;
            const double EndBaseZ = TotalRise;

            const Vector3 StartTop { Rx, StartY, StartBaseZ + RailingHeight };
            const Vector3 EndTop   { Rx, EndY,   EndBaseZ + RailingHeight };

            // Distribute vertical stanchion posts cleanly along the run
            const int InteriorPosts = std::max(1, StepCount / 3);
            for (int PostIdx = 0; PostIdx <= InteriorPosts; ++PostIdx)
            {
                const double Frac  = static_cast<double>(PostIdx) / static_cast<double>(InteriorPosts);
                const double Py    = StartY + Frac * (EndY - StartY);
                const double BaseZ = StartBaseZ + Frac * (EndBaseZ - StartBaseZ) - StepThickness;
                const double TopZ  = StartBaseZ + Frac * (EndBaseZ - StartBaseZ) + RailingHeight;
                const std::string Cap = std::string("RailingPost_") + SideTag + "_" + std::to_string(PostIdx + 1);
                (void)Rec.ExtrudeCylinderSegment(
                    { Rx, Py, BaseZ }, { Rx, Py, TopZ }, PostRadius, Cap, RailingMat);

                // Machined mounting collar at post base
                (void)Rec.ExtrudeCylinderSegment(
                    { Rx, Py, BaseZ - 0.004 }, { Rx, Py, BaseZ + 0.024 }, PostRadius * 1.55,
                    std::string("RailingCollar_") + SideTag + "_" + std::to_string(PostIdx + 1), RailingMat);
            }

            // Primary sloped tubular handrail
            (void)Rec.ExtrudeCylinderSegment(
                StartTop, EndTop, HandrailRadius,
                std::string("RailingHandrail_") + SideTag, RailingMat);

            // Optional intermediate guard rails
            if (MidRailEnabled)
            {
                for (int RailIdx = 1; RailIdx <= MidRailCount; ++RailIdx)
                {
                    const double Frac = static_cast<double>(RailIdx) / static_cast<double>(MidRailCount + 1);
                    const double MidZOffset = Frac * RailingHeight;
                    const Vector3 M0 { Rx, StartY, StartBaseZ + MidZOffset };
                    const Vector3 M1 { Rx, EndY,   EndBaseZ + MidZOffset };
                    (void)Rec.ExtrudeCylinderSegment(
                        M0, M1, std::max(0.008, HandrailRadius * 0.55),
                        std::string("RailingMidRail_") + SideTag + "_" + std::to_string(RailIdx), RailingMat);
                }
            }

            // Horizontal landing guard extension when LandingEnabled is also active
            if (LandingEnabled)
            {
                const double LandEndY = TotalRun + LandingDepth - PostRadius - 0.03;
                const Vector3 LandTopEnd { Rx, LandEndY, TotalRise + RailingHeight };
                (void)Rec.ExtrudeCylinderSegment(
                    { Rx, LandEndY, TotalRise - StepThickness }, LandTopEnd, PostRadius,
                    std::string("RailingLandingPost_") + SideTag, RailingMat);
                (void)Rec.ExtrudeCylinderSegment(
                    EndTop, LandTopEnd, HandrailRadius,
                    std::string("RailingLandingHandrail_") + SideTag, RailingMat);
                if (MidRailEnabled)
                {
                    for (int RailIdx = 1; RailIdx <= MidRailCount; ++RailIdx)
                    {
                        const double Frac = static_cast<double>(RailIdx) / static_cast<double>(MidRailCount + 1);
                        const double MidZ = TotalRise + Frac * RailingHeight;
                        (void)Rec.ExtrudeCylinderSegment(
                            { Rx, EndY, MidZ }, { Rx, LandEndY, MidZ }, std::max(0.008, HandrailRadius * 0.55),
                            std::string("RailingLandingMidRail_") + SideTag + "_" + std::to_string(RailIdx), RailingMat);
                    }
                }
            }
        };

        if (BuildLeft)  BuildRailingSide(-1.0, "Left");
        if (BuildRight) BuildRailingSide(+1.0, "Right");
    }

    MirrorModularControlsToParameters(OutDocument, OutDocument.ModularComponent);
    SyncModularColourChannelsToAppearance(OutDocument);
    return Rec.HealthyCondition && OutDocument.Summary.PresentCondition && OutDocument.Summary.SoundCondition;
}

bool BuildModularSafetyRailing(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)
{
    const double SpanLength       = std::clamp(QueryModularScalar(Definition, "SpanLength", 2.40), 0.80, 6.00);
    const double RailingHeight    = std::clamp(QueryModularScalar(Definition, "RailingHeight", 1.10), 0.75, 1.50);
    const int    PostCount        = std::clamp(QueryModularInteger(Definition, "PostCount", 3), 2, 8);
    const double PostRadius       = std::clamp(QueryModularScalar(Definition, "PostRadius", 0.022), 0.012, 0.045);
    const double HandrailRadius   = std::clamp(QueryModularScalar(Definition, "HandrailRadius", 0.024), 0.012, 0.045);
    const bool   MidRailEnabled   = QueryModularToggle(Definition, "MidRailEnabled", true);
    const int    MidRailCount     = std::clamp(QueryModularInteger(Definition, "MidRailCount", 2), 1, 3);
    const bool   KickPlateEnabled = QueryModularToggle(Definition, "KickPlateEnabled", true);
    const double KickPlateHeight  = std::clamp(QueryModularScalar(Definition, "KickPlateHeight", 0.14), 0.06, 0.30);

    OutDocument                  = CreateSketcherDocument(Definition.DisplayTitle.empty() ? "ModularSafetyRailing" : Definition.DisplayTitle);
    OutDocument.Tree.Description = "Parametric SolidArc Modular Safety Railing (stanchions, handrails, conditional mid-rails & kick-plate)";
    OutDocument.ModularComponent = Definition;
    OutDocument.ModularComponent.ActiveCondition = true;
    RegisterColourChannelsIntoAppearance(OutDocument, OutDocument.ModularComponent);

    const std::string PostMat      = ModularColourMatcapName("PostColour");
    const std::string HandrailMat  = ModularColourMatcapName("HandrailColour");
    const std::string KickPlateMat = ModularColourMatcapName("KickPlateColour");

    ModularSolidRecorder Rec { OutDocument, OutDiagnostic };
    const double HalfSpan = 0.5 * SpanLength;

    for (int I = 0; I < PostCount; ++I)
    {
        const double Frac = (PostCount > 1) ? (static_cast<double>(I) / static_cast<double>(PostCount - 1)) : 0.5;
        const double Px   = -HalfSpan + Frac * SpanLength;
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, 0.0 }),
            Px, 0.0, PostRadius * 4.5, PostRadius * 4.5, 0.008, 0.014,
            "PostBasePlate_" + std::to_string(I + 1), KickPlateMat);
        (void)Rec.ExtrudeCylinderSegment(
            { Px, 0.0, 0.014 }, { Px, 0.0, RailingHeight }, PostRadius,
            "PostColumn_" + std::to_string(I + 1), PostMat);
    }

    (void)Rec.ExtrudeCylinderSegment(
        { -HalfSpan - 0.03, 0.0, RailingHeight }, { HalfSpan + 0.03, 0.0, RailingHeight }, HandrailRadius,
        "TopHandrail", HandrailMat);

    if (MidRailEnabled)
    {
        const double BottomZ = KickPlateEnabled ? (KickPlateHeight + 0.05) : 0.12;
        for (int R = 1; R <= MidRailCount; ++R)
        {
            const double Frac = static_cast<double>(R) / static_cast<double>(MidRailCount + 1);
            const double Z    = BottomZ + Frac * (RailingHeight - BottomZ);
            (void)Rec.ExtrudeCylinderSegment(
                { -HalfSpan, 0.0, Z }, { HalfSpan, 0.0, Z }, std::max(0.010, HandrailRadius * 0.65),
                "MidRail_" + std::to_string(R), HandrailMat);
        }
    }

    if (KickPlateEnabled)
    {
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, 0.014 }),
            0.0, PostRadius + 0.010, SpanLength, 0.014, 0.002, KickPlateHeight,
            "KickPlate", KickPlateMat);
    }

    MirrorModularControlsToParameters(OutDocument, OutDocument.ModularComponent);
    SyncModularColourChannelsToAppearance(OutDocument);
    return Rec.HealthyCondition && OutDocument.Summary.PresentCondition && OutDocument.Summary.SoundCondition;
}

bool BuildModularShelvingRack(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)
{
    const double BayWidth         = std::clamp(QueryModularScalar(Definition, "BayWidth", 1.60), 0.70, 3.20);
    const double BayDepth         = std::clamp(QueryModularScalar(Definition, "BayDepth", 0.62), 0.35, 1.20);
    const double RackHeight       = std::clamp(QueryModularScalar(Definition, "RackHeight", 2.05), 0.90, 3.40);
    const int    ShelfCount       = std::clamp(QueryModularInteger(Definition, "ShelfCount", 4), 2, 8);
    const double ShelfThickness   = std::clamp(QueryModularScalar(Definition, "ShelfThickness", 0.038), 0.018, 0.08);
    const double UprightSize      = std::clamp(QueryModularScalar(Definition, "UprightSize", 0.048), 0.025, 0.09);
    const bool   BackBraceEnabled = QueryModularToggle(Definition, "BackBraceEnabled", true);
    const double BraceThickness   = std::clamp(QueryModularScalar(Definition, "BraceThickness", 0.018), 0.010, 0.04);
    const bool   CastorsEnabled   = QueryModularToggle(Definition, "CastorsEnabled", false);
    const double CastorRadius     = std::clamp(QueryModularScalar(Definition, "CastorRadius", 0.055), 0.030, 0.09);

    OutDocument                  = CreateSketcherDocument(Definition.DisplayTitle.empty() ? "ModularShelvingRack" : Definition.DisplayTitle);
    OutDocument.Tree.Description = "Parametric SolidArc Modular Shelving Rack (uprights, decks, conditional cross-brace & castors)";
    OutDocument.ModularComponent = Definition;
    OutDocument.ModularComponent.ActiveCondition = true;
    RegisterColourChannelsIntoAppearance(OutDocument, OutDocument.ModularComponent);

    const std::string FrameMat  = ModularColourMatcapName("FrameColour");
    const std::string ShelfMat  = ModularColourMatcapName("ShelfColour");
    const std::string AccentMat = ModularColourMatcapName("AccentColour");

    ModularSolidRecorder Rec { OutDocument, OutDiagnostic };
    const double BaseZ = CastorsEnabled ? (2.0 * CastorRadius + 0.02) : 0.0;
    const double HalfW = 0.5 * BayWidth;
    const double HalfD = 0.5 * BayDepth;

    int PostIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Px = Sx * (HalfW - 0.5 * UprightSize);
            const double Py = Sy * (HalfD - 0.5 * UprightSize);
            (void)Rec.ExtrudeBox(
                ConstructPlaneXY({ 0.0, 0.0, BaseZ }),
                Px, Py, UprightSize, UprightSize, 0.005, RackHeight,
                "RackUpright_" + std::to_string(PostIdx), FrameMat);

            if (CastorsEnabled)
            {
                (void)Rec.ExtrudeCylinderSegment(
                    { Px, Py - 0.022, CastorRadius }, { Px, Py + 0.022, CastorRadius }, CastorRadius,
                    "RackCastorWheel_" + std::to_string(PostIdx), FrameMat);
                (void)Rec.ExtrudeBox(
                    ConstructPlaneXY({ 0.0, 0.0, CastorRadius }),
                    Px, Py, UprightSize * 1.15, UprightSize * 1.15, 0.004, CastorRadius + 0.02,
                    "RackCastorFork_" + std::to_string(PostIdx), AccentMat);
            }
            ++PostIdx;
        }
    }

    const double FirstShelfZ = BaseZ + 0.14;
    const double TopShelfZ   = BaseZ + RackHeight - ShelfThickness - 0.06;
    for (int S = 0; S < ShelfCount; ++S)
    {
        const double Frac = (ShelfCount > 1) ? (static_cast<double>(S) / static_cast<double>(ShelfCount - 1)) : 0.5;
        const double Z    = FirstShelfZ + Frac * (TopShelfZ - FirstShelfZ);
        // Front & rear orange/accent load beams + recessed deck slab
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, Z - 0.025 }),
            0.0, -HalfD + 0.022, BayWidth - 2.0 * UprightSize, 0.036, 0.004, 0.055,
            "ShelfBeamFront_" + std::to_string(S + 1), AccentMat);
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, Z - 0.025 }),
            0.0, +HalfD - 0.022, BayWidth - 2.0 * UprightSize, 0.036, 0.004, 0.055,
            "ShelfBeamRear_" + std::to_string(S + 1), AccentMat);
        (void)Rec.ExtrudeBox(
            ConstructPlaneXY({ 0.0, 0.0, Z }),
            0.0, 0.0, BayWidth - 2.0 * UprightSize - 0.008, BayDepth - 0.078, 0.004, ShelfThickness,
            "ShelfDeck_" + std::to_string(S + 1), ShelfMat);
    }

    if (BackBraceEnabled)
    {
        const double BackY = HalfD - 0.5 * UprightSize;
        (void)Rec.ExtrudeCylinderSegment(
            { -HalfW + UprightSize, BackY, BaseZ + 0.16 },
            { +HalfW - UprightSize, BackY, BaseZ + RackHeight - 0.12 },
            0.5 * BraceThickness, "BackBraceDiagA", FrameMat);
        (void)Rec.ExtrudeCylinderSegment(
            { +HalfW - UprightSize, BackY, BaseZ + 0.16 },
            { -HalfW + UprightSize, BackY, BaseZ + RackHeight - 0.12 },
            0.5 * BraceThickness, "BackBraceDiagB", FrameMat);
    }

    MirrorModularControlsToParameters(OutDocument, OutDocument.ModularComponent);
    SyncModularColourChannelsToAppearance(OutDocument);
    return Rec.HealthyCondition && OutDocument.Summary.PresentCondition && OutDocument.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                               BUILDER REGISTRY
//------------------------------------------------------------------------------------------------------------------------

struct RegisteredModularBuilder
{
    ModularComponentRegistryEntry Entry {};
    ModularDefaultFactoryFunction DefaultFactory {};
    ModularBuilderFunction        Builder {};
};

std::mutex& ModularRegistryMutex()
{
    static std::mutex Mutex {};
    return Mutex;
}

std::vector<RegisteredModularBuilder>& ModularRegistryEntries()
{
    static std::vector<RegisteredModularBuilder> Entries = []()
    {
        std::vector<RegisteredModularBuilder> Built {};
        Built.push_back({
            { "ModularStaircase", "Modular Staircase", "Architectural" },
            &ConstructDefaultModularStaircaseDefinition,
            &BuildModularStaircase,
        });
        Built.push_back({
            { "ModularSafetyRailing", "Modular Safety Railing", "Architectural" },
            &ConstructDefaultModularSafetyRailingDefinition,
            &BuildModularSafetyRailing,
        });
        Built.push_back({
            { "ModularShelvingRack", "Modular Shelving Rack", "Architectural" },
            &ConstructDefaultModularShelvingRackDefinition,
            &BuildModularShelvingRack,
        });
        return Built;
    }();
    return Entries;
}

[[nodiscard]] const ModularControlDefinition* FindControl(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key) noexcept
{
    for (const ModularControlDefinition& Control : Definition.Controls)
    {
        if (Control.Key == Key) return &Control;
    }
    return nullptr;
}

[[nodiscard]] ModularControlDefinition* FindControlMutable(
    ModularComponentDefinition& Definition,
    std::string_view            Key) noexcept
{
    for (ModularControlDefinition& Control : Definition.Controls)
    {
        if (Control.Key == Key) return &Control;
    }
    return nullptr;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                   PUBLIC FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

const char* ModularControlKindLabel(ModularControlKind Kind) noexcept
{
    switch (Kind)
    {
    case ModularControlKind::Scalar:  return "Scalar";
    case ModularControlKind::Integer: return "Integer";
    case ModularControlKind::Toggle:  return "Toggle";
    case ModularControlKind::Choice:  return "Choice";
    }
    return "Scalar";
}

ModularControlKind ParseModularControlKindLabel(const std::string& Label) noexcept
{
    if (Label == "Integer") return ModularControlKind::Integer;
    if (Label == "Toggle")  return ModularControlKind::Toggle;
    if (Label == "Choice")  return ModularControlKind::Choice;
    return ModularControlKind::Scalar;
}

std::string ModularColourMatcapName(std::string_view ChannelKey)
{
    return "Channel:" + std::string(ChannelKey);
}

bool QueryModularControlVisible(
    const ModularComponentDefinition& Definition,
    const ModularControlDefinition&   Control) noexcept
{
    const ModularControlDefinition* Cursor = &Control;
    for (int Depth = 0; Depth < 8 && Cursor != nullptr && !Cursor->GateToggleKey.empty(); ++Depth)
    {
        const ModularControlDefinition* Gate = FindControl(Definition, Cursor->GateToggleKey);
        if (Gate == nullptr) return true;
        if (Gate->ToggleEnabled != Cursor->GateExpectedEnabled) return false;
        Cursor = Gate;
    }
    return true;
}

double QueryModularScalar(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    double                            Fallback) noexcept
{
    const ModularControlDefinition* Control = FindControl(Definition, Key);
    return (Control != nullptr) ? Control->NumericReading : Fallback;
}

int QueryModularInteger(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    int                               Fallback) noexcept
{
    const ModularControlDefinition* Control = FindControl(Definition, Key);
    return (Control != nullptr) ? static_cast<int>(std::llround(Control->NumericReading)) : Fallback;
}

bool QueryModularToggle(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    bool                              Fallback) noexcept
{
    const ModularControlDefinition* Control = FindControl(Definition, Key);
    return (Control != nullptr) ? Control->ToggleEnabled : Fallback;
}

int QueryModularChoice(
    const ModularComponentDefinition& Definition,
    std::string_view                  Key,
    int                               Fallback) noexcept
{
    const ModularControlDefinition* Control = FindControl(Definition, Key);
    return (Control != nullptr) ? static_cast<int>(std::llround(Control->NumericReading)) : Fallback;
}

bool AssignModularScalar(ModularComponentDefinition& Definition, std::string_view Key, double NumericReading) noexcept
{
    ModularControlDefinition* Control = FindControlMutable(Definition, Key);
    if (Control == nullptr) return false;
    Control->NumericReading = std::clamp(NumericReading, Control->LowLimit, Control->HighLimit);
    return true;
}

bool AssignModularInteger(ModularComponentDefinition& Definition, std::string_view Key, int IntegerReading) noexcept
{
    ModularControlDefinition* Control = FindControlMutable(Definition, Key);
    if (Control == nullptr) return false;
    Control->NumericReading = std::clamp(static_cast<double>(IntegerReading), Control->LowLimit, Control->HighLimit);
    return true;
}

bool AssignModularToggle(ModularComponentDefinition& Definition, std::string_view Key, bool ToggleEnabled) noexcept
{
    ModularControlDefinition* Control = FindControlMutable(Definition, Key);
    if (Control == nullptr) return false;
    Control->ToggleEnabled = ToggleEnabled;
    return true;
}

bool AssignModularChoice(ModularComponentDefinition& Definition, std::string_view Key, int ChoiceIndex) noexcept
{
    ModularControlDefinition* Control = FindControlMutable(Definition, Key);
    if (Control == nullptr) return false;
    const double Upper = Control->ChoiceLabels.empty()
        ? Control->HighLimit
        : static_cast<double>(Control->ChoiceLabels.size() - 1u);
    Control->NumericReading = std::clamp(static_cast<double>(ChoiceIndex), 0.0, Upper);
    return true;
}

bool AssignModularColourChannel(
    SketcherDocument&            Document,
    std::string_view             ChannelKey,
    const std::array<double, 3>& Rgb,
    double                       Roughness,
    double                       Metallic,
    SketcherSurfaceFinish        Finish)
{
    bool Updated = false;
    for (ModularColourChannel& Channel : Document.ModularComponent.ColourChannels)
    {
        if (Channel.Key == ChannelKey)
        {
            Channel.Rgb       = { std::clamp(Rgb[0], 0.0, 1.0), std::clamp(Rgb[1], 0.0, 1.0), std::clamp(Rgb[2], 0.0, 1.0) };
            Channel.Roughness = std::clamp(Roughness, 0.02, 1.0);
            Channel.Metallic  = std::clamp(Metallic, 0.0, 1.0);
            Channel.Finish    = Finish;
            Updated           = true;
            break;
        }
    }
    if (Updated)
    {
        SyncModularColourChannelsToAppearance(Document);
    }
    return Updated;
}

void SyncModularColourChannelsToAppearance(SketcherDocument& Document)
{
    if (!Document.ModularComponent.ActiveCondition) return;
    RegisterColourChannelsIntoAppearance(Document, Document.ModularComponent);

    for (const ModularColourChannel& Channel : Document.ModularComponent.ColourChannels)
    {
        const std::string MatcapName = ModularColourMatcapName(Channel.Key);
        for (const std::string& BodyKey : Channel.BoundBodyKeys)
        {
            Document.Appearance.BodyMatcaps[BodyKey] = MatcapName;
        }
        if (!Channel.BoundCaptionPrefixes.empty())
        {
            for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
            {
                for (const std::string& Prefix : Channel.BoundCaptionPrefixes)
                {
                    if (!Prefix.empty() && Body.Caption.rfind(Prefix, 0) == 0)
                    {
                        Document.Appearance.BodyMatcaps[Body.Key] = MatcapName;
                        break;
                    }
                }
            }
        }
    }
}

ModularComponentDefinition ConstructDefaultModularStaircaseDefinition()
{
    ModularComponentDefinition Def {};
    Def.ActiveCondition     = true;
    Def.ComponentIdentifier = "ModularStaircase";
    Def.DisplayTitle        = "Modular Staircase";
    Def.CategoryLabel       = "Architectural";

    Def.Controls = {
        // Steps group
        { "StepLength",    "Step Length (Tread Depth)", "Steps", "m", ModularControlKind::Scalar,  0.30,  false, 0.18, 0.60, 0.01 },
        { "StepWidth",     "Step Width",                "Steps", "m", ModularControlKind::Scalar,  1.20,  false, 0.60, 3.20, 0.05 },
        { "StepThickness", "Step Thickness",            "Steps", "m", ModularControlKind::Scalar,  0.055, false, 0.025, 0.16, 0.005 },
        { "StepCount",     "Step Count",                "Steps", "",  ModularControlKind::Integer, 10.0,  false, 2.0,  24.0, 1.0 },
        { "RiserHeight",   "Riser Height",              "Steps", "m", ModularControlKind::Scalar,  0.19,  false, 0.12, 0.28, 0.005 },

        // Structure group (boolean toggles with conditional dependent controls)
        { "StringersEnabled",  "Include Side Stringers", "Structure", "",  ModularControlKind::Toggle, 0.0,  true,  0.0, 1.0, 1.0 },
        { "StringerThickness", "Stringer Thickness",     "Structure", "m", ModularControlKind::Scalar, 0.050, false, 0.020, 0.12, 0.005, {}, "StringersEnabled", true },
        { "StringerDepth",     "Stringer Beam Depth",    "Structure", "m", ModularControlKind::Scalar, 0.22,  false, 0.10,  0.40, 0.01,  {}, "StringersEnabled", true },
        { "LandingEnabled",    "Include Top Landing",    "Structure", "",  ModularControlKind::Toggle, 0.0,  true,  0.0, 1.0, 1.0 },
        { "LandingDepth",      "Landing Depth",          "Structure", "m", ModularControlKind::Scalar, 0.95,  false, 0.50,  2.50, 0.05,  {}, "LandingEnabled", true },

        // Railing group (RailingEnabled boolean unlocks side selector, height, radii, and nested MidRail controls!)
        { "RailingEnabled", "Include Railing",   "Railing", "",  ModularControlKind::Toggle,  0.0,   true,  0.0,   1.0,   1.0 },
        { "RailingSide",    "Railing Side",      "Railing", "",  ModularControlKind::Choice,  0.0,   false, 0.0,   2.0,   1.0, { "Both Sides", "Left Only", "Right Only" }, "RailingEnabled", true },
        { "RailingHeight",  "Railing Height",    "Railing", "m", ModularControlKind::Scalar,  0.96,  false, 0.70,  1.35,  0.02, {}, "RailingEnabled", true },
        { "HandrailRadius", "Handrail Radius",   "Railing", "m", ModularControlKind::Scalar,  0.024, false, 0.012, 0.045, 0.002, {}, "RailingEnabled", true },
        { "PostRadius",     "Post Radius",       "Railing", "m", ModularControlKind::Scalar,  0.018, false, 0.010, 0.040, 0.002, {}, "RailingEnabled", true },
        { "MidRailEnabled", "Include Mid Rails", "Railing", "",  ModularControlKind::Toggle,  0.0,   true,  0.0,   1.0,   1.0,  {}, "RailingEnabled", true },
        { "MidRailCount",   "Mid Rail Count",    "Railing", "",  ModularControlKind::Integer, 2.0,   false, 1.0,   3.0,   1.0,  {}, "MidRailEnabled", true },
    };

    Def.ColourChannels = {
        { "TreadColour",    "Step Treads & Landing", { 0.62, 0.44, 0.27 }, 0.52, 0.0, SketcherSurfaceFinish::Paint,   {}, { "Tread_", "TopLanding" } },
        { "StringerColour", "Structural Stringers",  { 0.19, 0.21, 0.25 }, 0.28, 0.85, SketcherSurfaceFinish::Metal,  {}, { "Stringer" } },
        { "RailingColour",  "Railing & Stanchions",  { 0.80, 0.82, 0.86 }, 0.16, 0.95, SketcherSurfaceFinish::Brushed,{}, { "Railing" } },
    };

    return Def;
}

ModularComponentDefinition ConstructDefaultModularSafetyRailingDefinition()
{
    ModularComponentDefinition Def {};
    Def.ActiveCondition     = true;
    Def.ComponentIdentifier = "ModularSafetyRailing";
    Def.DisplayTitle        = "Modular Safety Railing";
    Def.CategoryLabel       = "Architectural";

    Def.Controls = {
        { "SpanLength",       "Span Length",        "Dimensions", "m", ModularControlKind::Scalar,  2.40,  false, 0.80,  6.00,  0.10 },
        { "RailingHeight",    "Railing Height",     "Dimensions", "m", ModularControlKind::Scalar,  1.10,  false, 0.75,  1.50,  0.02 },
        { "PostCount",        "Post Count",         "Dimensions", "",  ModularControlKind::Integer, 3.0,   false, 2.0,   8.0,   1.0 },
        { "PostRadius",       "Post Radius",        "Dimensions", "m", ModularControlKind::Scalar,  0.022, false, 0.012, 0.045, 0.002 },
        { "HandrailRadius",   "Handrail Radius",    "Dimensions", "m", ModularControlKind::Scalar,  0.024, false, 0.012, 0.045, 0.002 },
        { "MidRailEnabled",   "Include Mid Rails",  "Guard",      "",  ModularControlKind::Toggle,  0.0,   true,  0.0,   1.0,   1.0 },
        { "MidRailCount",     "Mid Rail Count",     "Guard",      "",  ModularControlKind::Integer, 2.0,   false, 1.0,   3.0,   1.0, {}, "MidRailEnabled", true },
        { "KickPlateEnabled", "Include Kick Plate", "Guard",      "",  ModularControlKind::Toggle,  0.0,   true,  0.0,   1.0,   1.0 },
        { "KickPlateHeight",  "Kick Plate Height",  "Guard",      "m", ModularControlKind::Scalar,  0.14,  false, 0.06,  0.30,  0.01, {}, "KickPlateEnabled", true },
    };

    Def.ColourChannels = {
        { "PostColour",      "Safety Posts",    { 0.90, 0.68, 0.08 }, 0.28, 0.15, SketcherSurfaceFinish::Paint, {}, { "PostColumn_" } },
        { "HandrailColour",  "Guard Handrails", { 0.92, 0.72, 0.10 }, 0.24, 0.15, SketcherSurfaceFinish::Paint, {}, { "TopHandrail", "MidRail_" } },
        { "KickPlateColour", "Base & Kickplate",{ 0.22, 0.24, 0.28 }, 0.35, 0.80, SketcherSurfaceFinish::Metal, {}, { "KickPlate", "PostBasePlate_" } },
    };

    return Def;
}

ModularComponentDefinition ConstructDefaultModularShelvingRackDefinition()
{
    ModularComponentDefinition Def {};
    Def.ActiveCondition     = true;
    Def.ComponentIdentifier = "ModularShelvingRack";
    Def.DisplayTitle        = "Modular Shelving Rack";
    Def.CategoryLabel       = "Architectural";

    Def.Controls = {
        { "BayWidth",         "Bay Width",          "Dimensions", "m", ModularControlKind::Scalar,  1.60,  false, 0.70,  3.20,  0.05 },
        { "BayDepth",         "Bay Depth",          "Dimensions", "m", ModularControlKind::Scalar,  0.62,  false, 0.35,  1.20,  0.02 },
        { "RackHeight",       "Rack Height",        "Dimensions", "m", ModularControlKind::Scalar,  2.05,  false, 0.90,  3.40,  0.05 },
        { "ShelfCount",       "Shelf Count",        "Dimensions", "",  ModularControlKind::Integer, 4.0,   false, 2.0,   8.0,   1.0 },
        { "ShelfThickness",   "Shelf Thickness",    "Dimensions", "m", ModularControlKind::Scalar,  0.038, false, 0.018, 0.080, 0.004 },
        { "UprightSize",      "Upright Post Size",  "Dimensions", "m", ModularControlKind::Scalar,  0.048, false, 0.025, 0.090, 0.004 },
        { "BackBraceEnabled", "Include Cross Brace","Options",    "",  ModularControlKind::Toggle,  0.0,   true,  0.0,   1.0,   1.0 },
        { "BraceThickness",   "Brace Diameter",     "Options",    "m", ModularControlKind::Scalar,  0.018, false, 0.010, 0.040, 0.002, {}, "BackBraceEnabled", true },
        { "CastorsEnabled",   "Include Castors",    "Options",    "",  ModularControlKind::Toggle,  0.0,   false, 0.0,   1.0,   1.0 },
        { "CastorRadius",     "Castor Wheel Radius","Options",    "m", ModularControlKind::Scalar,  0.055, false, 0.030, 0.090, 0.005, {}, "CastorsEnabled", true },
    };

    Def.ColourChannels = {
        { "FrameColour",  "Steel Uprights",  { 0.18, 0.21, 0.26 }, 0.30, 0.85, SketcherSurfaceFinish::Metal, {}, { "RackUpright_", "BackBrace", "RackCastorWheel_" } },
        { "ShelfColour",  "Timber Decks",    { 0.64, 0.47, 0.30 }, 0.56, 0.0,  SketcherSurfaceFinish::Paint, {}, { "ShelfDeck_" } },
        { "AccentColour", "Load Crossbeams", { 0.86, 0.34, 0.10 }, 0.26, 0.20, SketcherSurfaceFinish::Paint, {}, { "ShelfBeam", "RackCastorFork_" } },
    };

    return Def;
}

void RegisterModularComponentBuilder(
    const ModularComponentRegistryEntry& Entry,
    ModularDefaultFactoryFunction        DefaultFactory,
    ModularBuilderFunction               Builder)
{
    std::lock_guard<std::mutex> Guard(ModularRegistryMutex());
    auto& Entries = ModularRegistryEntries();
    for (RegisteredModularBuilder& Existing : Entries)
    {
        if (Existing.Entry.Identifier == Entry.Identifier)
        {
            Existing.Entry          = Entry;
            Existing.DefaultFactory = std::move(DefaultFactory);
            Existing.Builder        = std::move(Builder);
            return;
        }
    }
    Entries.push_back({ Entry, std::move(DefaultFactory), std::move(Builder) });
}

std::vector<ModularComponentRegistryEntry> QueryRegisteredModularComponents()
{
    std::lock_guard<std::mutex> Guard(ModularRegistryMutex());
    const auto& Entries = ModularRegistryEntries();
    std::vector<ModularComponentRegistryEntry> List {};
    List.reserve(Entries.size());
    for (const RegisteredModularBuilder& Item : Entries)
    {
        List.push_back(Item.Entry);
    }
    return List;
}

bool ConstructModularComponentByIdentifier(
    std::string_view  Identifier,
    SketcherDocument& OutDocument,
    std::string&      OutDiagnostic)
{
    ModularDefaultFactoryFunction DefaultFactory {};
    ModularBuilderFunction        Builder {};
    {
        std::lock_guard<std::mutex> Guard(ModularRegistryMutex());
        for (const RegisteredModularBuilder& Item : ModularRegistryEntries())
        {
            if (Item.Entry.Identifier == Identifier)
            {
                DefaultFactory = Item.DefaultFactory;
                Builder        = Item.Builder;
                break;
            }
        }
    }
    if (!DefaultFactory || !Builder)
    {
        OutDiagnostic = "unknown modular component identifier: " + std::string(Identifier);
        return false;
    }
    const ModularComponentDefinition Def = DefaultFactory();
    return Builder(Def, OutDocument, OutDiagnostic);
}

bool ConstructModularComponentDocument(
    const ModularComponentDefinition& Definition,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)
{
    ModularBuilderFunction Builder {};
    {
        std::lock_guard<std::mutex> Guard(ModularRegistryMutex());
        for (const RegisteredModularBuilder& Item : ModularRegistryEntries())
        {
            if (Item.Entry.Identifier == Definition.ComponentIdentifier)
            {
                Builder = Item.Builder;
                break;
            }
        }
    }
    if (!Builder)
    {
        OutDiagnostic = "no parametric builder registered for " + Definition.ComponentIdentifier;
        return false;
    }
    return Builder(Definition, OutDocument, OutDiagnostic);
}

bool RebuildModularComponentDocument(
    SketcherDocument& Document,
    std::string&      OutDiagnostic)
{
    if (!Document.ModularComponent.ActiveCondition)
    {
        OutDiagnostic = "document is not a modular component";
        return false;
    }

    ModularBuilderFunction Builder {};
    {
        std::lock_guard<std::mutex> Guard(ModularRegistryMutex());
        for (const RegisteredModularBuilder& Item : ModularRegistryEntries())
        {
            if (Item.Entry.Identifier == Document.ModularComponent.ComponentIdentifier)
            {
                Builder = Item.Builder;
                break;
            }
        }
    }

    if (Builder)
    {
        const ModularComponentDefinition PreservedDef = Document.ModularComponent;
        const std::string                PreservedTitle = Document.Title;
        SketcherDocument Rebuilt {};
        if (!Builder(PreservedDef, Rebuilt, OutDiagnostic))
        {
            return false;
        }
        Rebuilt.Title            = PreservedTitle.empty() ? PreservedDef.DisplayTitle : PreservedTitle;
        Rebuilt.ModularComponent = PreservedDef;
        SyncModularColourChannelsToAppearance(Rebuilt);
        Document = std::move(Rebuilt);
        return true;
    }

    // Custom user-authored modular component: sync controls into FeatureTree parameters + toggle gated body visibility
    for (const ModularControlDefinition& Control : Document.ModularComponent.Controls)
    {
        if (!QueryModularControlVisible(Document.ModularComponent, Control)) continue;

        if (Control.Kind == ModularControlKind::Toggle)
        {
            (void)AssignFeatureParameter(Document.Tree, Control.Key, Control.ToggleEnabled ? 1.0 : 0.0);
            if (!Control.GatedBodyCaptions.empty())
            {
                for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
                {
                    for (const std::string& Prefix : Control.GatedBodyCaptions)
                    {
                        if (!Prefix.empty() && Body.Caption.rfind(Prefix, 0) == 0)
                        {
                            if (Control.ToggleEnabled)
                            {
                                Document.Appearance.HiddenBodies.erase(Body.Key);
                            }
                            else
                            {
                                Document.Appearance.HiddenBodies.insert(Body.Key);
                            }
                        }
                    }
                }
            }
        }
        else
        {
            (void)AssignFeatureParameter(Document.Tree, Control.Key, Control.NumericReading);
        }
    }

    RegenerateSketcherDocument(Document, false);
    SyncModularColourChannelsToAppearance(Document);
    return Document.Summary.PresentCondition;
}

void PromoteDocumentToModularComponent(
    SketcherDocument& Document,
    std::string_view  DisplayTitle,
    std::string_view  CategoryLabel)
{
    ModularComponentDefinition& Def = Document.ModularComponent;
    Def.ActiveCondition = true;
    if (Def.ComponentIdentifier.empty())
    {
        Def.ComponentIdentifier = "CustomModularComponent";
    }
    if (!DisplayTitle.empty())
    {
        Def.DisplayTitle = std::string(DisplayTitle);
    }
    else if (Def.DisplayTitle.empty())
    {
        Def.DisplayTitle = Document.Title.empty() ? "Custom Modular Component" : Document.Title;
    }
    if (!CategoryLabel.empty())
    {
        Def.CategoryLabel = std::string(CategoryLabel);
    }
    else if (Def.CategoryLabel.empty())
    {
        Def.CategoryLabel = "Custom";
    }

    // Promote user FeatureParameters into ModularControlDefinitions when Controls is still empty
    if (Def.Controls.empty())
    {
        for (const FeatureParameter& Param : Document.Tree.Parameters)
        {
            if (Param.Name.find('.') != std::string::npos) continue;
            ModularControlDefinition Control {};
            Control.Key            = Param.Name;
            Control.Label          = Param.Description.empty() ? Param.Name : Param.Description;
            Control.Group          = "Parameters";
            Control.UnitLabel      = "m";
            Control.Kind           = ModularControlKind::Scalar;
            Control.NumericReading = Param.Value;
            Control.LowLimit       = Param.Low;
            Control.HighLimit      = std::max(Param.High, Param.Low + 0.01);
            Control.StepIncrement  = std::max(0.001, 0.01 * (Control.HighLimit - Control.LowLimit));
            Def.Controls.push_back(std::move(Control));
        }
    }

    // Create default primary colour channel bound to existing bodies when ColourChannels is empty
    if (Def.ColourChannels.empty())
    {
        ModularColourChannel Primary {};
        Primary.Key       = "PrimaryColour";
        Primary.Label     = "Primary Finish";
        Primary.Rgb       = { 0.62, 0.65, 0.70 };
        Primary.Roughness = 0.32;
        Primary.Metallic  = 0.20;
        Primary.Finish    = SketcherSurfaceFinish::Paint;
        for (const SketcherBodyFigures& Body : Document.Summary.Bodies)
        {
            Primary.BoundBodyKeys.push_back(Body.Key);
        }
        Def.ColourChannels.push_back(std::move(Primary));
    }

    SyncModularColourChannelsToAppearance(Document);
}

bool SaveModularComponentDocument(
    const SketcherDocument&                                   Document,
    const std::filesystem::path&                              TargetPath,
    const GeometrySpace::Parametric::SolidArcCompileSettings& CompileSettings,
    std::string&                                              OutDiagnostic)
{
    OutDiagnostic.clear();
    return Codecs::SolidArcContainerEncoder::EncodeDocumentToFile(
        Document,
        TargetPath,
        CompileSettings,
        {},
        nullptr,
        OutDiagnostic);
}

bool LoadModularComponentDocument(
    const std::filesystem::path& SourcePath,
    SketcherDocument&            OutDocument,
    std::string&                 OutDiagnostic)
{
    OutDiagnostic.clear();
    const SketcherDocumentFile File = LoadSketcherDocumentFile(SourcePath.string());
    if (!File.Refusal.empty())
    {
        OutDiagnostic = File.Refusal;
        return false;
    }

    OutDocument                  = CreateSketcherDocument(File.Title);
    OutDocument.Tree             = File.Tree;
    OutDocument.Captions         = File.Captions;
    OutDocument.ImagePlanes      = File.ImagePlanes;
    OutDocument.ReferenceSurfaces = File.ReferenceSurfaces;
    OutDocument.PreviewPngBytes  = File.PreviewPngBytes;
    OutDocument.Appearance       = File.Appearance;
    OutDocument.ModularComponent = File.ModularComponent;
    OutDocument.DrawingSheet     = File.DrawingSheet;
    OutDocument.Dimensions       = File.Dimensions;
    RegenerateSketcherDocument(OutDocument, true);
    SyncModularColourChannelsToAppearance(OutDocument);
    return true;
}

} // namespace Frontier::Workspaces::Sketcher
