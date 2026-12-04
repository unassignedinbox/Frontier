/*============================================================================================================================================
                                                      SOLIDARCPROPLIBRARY.CPP
============================================================================================================================================*/
// 🧩 Parametric SolidArc B-rep CAD authoring suite for all 12 studio, stage, workshop, and racing pit garage props

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcPropLibrary.h"

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

#include <algorithm>
#include <cmath>
#include <numbers>
#include <string>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace Frontier::GeometrySpace::Parametric;

constexpr double PiValue    = std::numbers::pi;
constexpr double TwoPiValue = 2.0 * std::numbers::pi;

//------------------------------------------------------------------------------------------------------------------------
//                                             B-REP AUTHORING PRIMITIVES
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] OrthonormalBasis ConstructPlaneXY(Vector3 Origin) noexcept
{
    return { Origin, { 1.0, 0.0, 0.0 }, { 0.0, 1.0, 0.0 }, { 0.0, 0.0, 1.0 } };
}

[[nodiscard]] OrthonormalBasis ConstructPlaneXZ(Vector3 Origin) noexcept
{
    // Sketch +X -> World +X, Sketch +Y -> World +Z, Extrude +ZAxis -> World -Y
    return { Origin, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }, { 0.0, -1.0, 0.0 } };
}

[[nodiscard]] OrthonormalBasis ConstructPlaneYZ(Vector3 Origin) noexcept
{
    return { Origin, { 0.0, 1.0, 0.0 }, { 0.0, 0.0, 1.0 }, { 1.0, 0.0, 0.0 } };
}

[[nodiscard]] OrthonormalBasis ConstructBasisFromAxes(Vector3 Origin, Vector3 AxisX, Vector3 AxisY) noexcept
{
    const Vector3 X = Normalize(AxisX);
    const Vector3 Y = Normalize(AxisY - X * Dot(AxisY, X));
    const Vector3 Z = Normalize(Cross(X, Y));
    return { Origin, X, Y, Z };
}

[[nodiscard]] OrthonormalBasis ConstructSegmentPlane(Vector3 StartPt, Vector3 EndPt) noexcept
{
    const Vector3 Delta = EndPt - StartPt;
    const double  Len   = Length(Delta);
    const Vector3 ZAxis = (Len > 1.0e-7) ? (Delta * (1.0 / Len)) : Vector3{ 0.0, 0.0, 1.0 };
    const Vector3 Ref   = (std::abs(ZAxis.Z) < 0.92) ? Vector3{ 0.0, 0.0, 1.0 } : Vector3{ 1.0, 0.0, 0.0 };
    const Vector3 XAxis = Normalize(Cross(Ref, ZAxis));
    const Vector3 YAxis = Normalize(Cross(ZAxis, XAxis));
    return { StartPt, XAxis, YAxis, ZAxis };
}

[[nodiscard]] OrthonormalBasis ConstructRotatedBoxBasis(
    Vector3 Center,
    double  YawRad,
    double  PitchRad,
    double  RollRad) noexcept
{
    const auto Rotate = [&](Vector3 V) noexcept -> Vector3
    {
        if (std::abs(RollRad) > 1.0e-6)
        {
            const double C = std::cos(RollRad), S = std::sin(RollRad);
            V = { V.X * C - V.Z * S, V.Y, V.X * S + V.Z * C };
        }
        if (std::abs(PitchRad) > 1.0e-6)
        {
            const double C = std::cos(PitchRad), S = std::sin(PitchRad);
            V = { V.X, V.Y * C - V.Z * S, V.Y * S + V.Z * C };
        }
        if (std::abs(YawRad) > 1.0e-6)
        {
            const double C = std::cos(YawRad), S = std::sin(YawRad);
            V = { V.X * C - V.Y * S, V.X * S + V.Y * C, V.Z };
        }
        return V;
    };
    const Vector3 X = Rotate({ 1.0, 0.0, 0.0 });
    const Vector3 Y = Rotate({ 0.0, 1.0, 0.0 });
    const Vector3 Z = Rotate({ 0.0, 0.0, 1.0 });
    return { Center, X, Y, Z };
}

// Convert HTML Studio Y-up coordinates (Hx, Hy, Hz) directly into FrontierWorldZUp (Hx, -Hz, Hy)
[[nodiscard]] constexpr Vector3 FromStudioCoords(double Hx, double Hy, double Hz) noexcept
{
    return { Hx, -Hz, Hy };
}

struct PropSolidRecorder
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

    [[nodiscard]] FeatureCombination SeparateCombination() const noexcept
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

    // Centered box in world Z-up with optional Euler rotation (radians)
    std::string Box(
        Vector3            Center,
        Vector3            FullSize,
        double             CornerRadius,
        const std::string& CaptionText,
        const std::string& MatcapName,
        double             YawRad   = 0.0,
        double             PitchRad = 0.0,
        double             RollRad  = 0.0)
    {
        if (!HealthyCondition || FullSize.X <= 1.0e-5 || FullSize.Y <= 1.0e-5 || FullSize.Z <= 1.0e-5) return {};
        OrthonormalBasis Plane = ConstructRotatedBoxBasis(Center, YawRad, PitchRad, RollRad);
        Plane.Origin = Center - Plane.ZAxis * (0.5 * FullSize.Z);

        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Rectangle;
        Req.PlaneCondition  = true;
        Req.Plane           = Plane;
        Req.CentreCondition = true;
        Req.FillCondition   = true;
        Req.Points          = { { 0.0, 0.0 }, { 0.5 * FullSize.X, 0.5 * FullSize.Y } };
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        if (CornerRadius > 1.0e-4)
        {
            const double SafeRad = std::min(CornerRadius, 0.40 * std::min(FullSize.X, FullSize.Y));
            if (SafeRad > 1.0e-4)
            {
                SketcherCornerRequest Corner {};
                Corner.Sketches = { SketchLabel };
                Corner.Size     = SafeRad;
                Corner.Shape    = SketchCornerShape::Fillet;
                if (!Record(CutSketcherSketchCorners(Document, Corner), CaptionText.c_str())) return {};
            }
        }

        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, FullSize.Z, SeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    // Manifold solid cylinder between StartPt and EndPt
    std::string Cylinder(
        Vector3            StartPt,
        Vector3            EndPt,
        double             Radius,
        const std::string& CaptionText,
        const std::string& MatcapName)
    {
        const double Len = Length(EndPt - StartPt);
        if (!HealthyCondition || Len <= 1.0e-4 || Radius <= 1.0e-4) return {};

        const OrthonormalBasis Plane = ConstructSegmentPlane(StartPt, EndPt);
        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Circle;
        Req.PlaneCondition  = true;
        Req.Plane           = Plane;
        Req.CentreCondition = true;
        Req.FillCondition   = true;
        Req.Points          = { { 0.0, 0.0 }, { Radius, 0.0 } };
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, Len, SeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    // Hollow ring / tube extruded between StartPt and EndPt via concentric circles
    std::string Tube(
        Vector3            StartPt,
        Vector3            EndPt,
        double             OuterRadius,
        double             InnerRadius,
        const std::string& CaptionText,
        const std::string& MatcapName)
    {
        const double Len = Length(EndPt - StartPt);
        if (!HealthyCondition || Len <= 1.0e-4 || OuterRadius <= InnerRadius + 1.0e-4 || InnerRadius <= 1.0e-4) return {};

        SketcherConstructRequest Req {};
        Req.Kind           = SketcherConstructCategory::Tube;
        Req.Combination    = SeparateCombination();
        Req.PlaneCondition = true;
        Req.Plane          = ConstructSegmentPlane(StartPt, EndPt);
        Req.Position       = { 0.0, 0.0, 0.0 };
        Req.Radius         = OuterRadius;
        Req.Inner          = InnerRadius;
        Req.Height         = Len;
        if (!Record(ConstructSketcherPrimitive(Document, Req), CaptionText.c_str())) return {};
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    // Manifold revolved axisymmetric profile in XZ plane about X = 0 (Z axis vertical)
    std::string RevolveProfileZ(
        Vector3                     BaseOrigin,
        const std::vector<Vector2>& ProfileRZ,
        const std::string&          CaptionText,
        const std::string&          MatcapName)
    {
        if (!HealthyCondition || ProfileRZ.size() < 3u) return {};

        SketcherDrawingRequest Req {};
        Req.Kind            = SketcherDrawingCategory::Line;
        Req.PlaneCondition  = true;
        Req.Plane           = ConstructPlaneXZ(BaseOrigin);
        Req.ClosedCondition = true;
        Req.FillCondition   = true;
        Req.Points          = ProfileRZ;
        if (!Record(DrawSketcherSketch(Document, Req), CaptionText.c_str())) return {};
        const std::string SketchLabel = LatestStepLabel();

        SketcherRevolveAxis RevAxis {};
        RevAxis.Line      = -1;
        RevAxis.Origin    = { 0.0, 0.0 };
        RevAxis.Direction = { 0.0, 1.0 };
        if (!Record(RevolveSketcherSketch(Document, SketchLabel, RevAxis, TwoPiValue, SeparateCombination(), {}),
                    CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    // Manifold extruded 2D polygon on arbitrary plane
    std::string Polygon(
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
        if (!Record(ExtrudeSketcherSketch(Document, SketchLabel, Distance, SeparateCombination(), {}), CaptionText.c_str()))
        {
            return {};
        }
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }

    // Coiled floor cable ring constructed from smooth torus primitive
    std::string CoiledCable(
        Vector3            Center,
        double             MajorRadius,
        double             TubeRadius,
        const std::string& CaptionText,
        const std::string& MatcapName)
    {
        if (!HealthyCondition || MajorRadius <= TubeRadius + 1.0e-4) return {};
        SketcherConstructRequest Req {};
        Req.Kind           = SketcherConstructCategory::Torus;
        Req.Combination    = SeparateCombination();
        Req.PlaneCondition = true;
        Req.Plane          = ConstructPlaneXY(Center);
        Req.Position       = { 0.0, 0.0, 0.0 };
        Req.Major          = MajorRadius;
        Req.Minor          = TubeRadius;
        if (!Record(ConstructSketcherPrimitive(Document, Req), CaptionText.c_str())) return {};
        const std::string BodyKey = LatestBodyKey();
        StyleBody(BodyKey, CaptionText, MatcapName);
        return BodyKey;
    }
};

void InitializePropDocument(
    SketcherDocument&                 OutDocument,
    const ModularComponentDefinition& Definition,
    std::string_view                  Summary)
{
    OutDocument                  = CreateSketcherDocument(Definition.DisplayTitle);
    OutDocument.Tree.Description = std::string(Summary);
    OutDocument.ModularComponent = Definition;
    OutDocument.ModularComponent.ActiveCondition = true;
    for (const ModularColourChannel& Channel : Definition.ColourChannels)
    {
        SketcherColourChannel Swatch {};
        Swatch.Name      = ModularColourMatcapName(Channel.Key);
        Swatch.Label     = Channel.Label;
        Swatch.Rgb       = Channel.Rgb;
        Swatch.Roughness = Channel.Roughness;
        Swatch.Metallic  = Channel.Metallic;
        Swatch.Finish    = Channel.Finish;
        OutDocument.Appearance.ColourChannels.push_back(std::move(Swatch));
    }
}

void FinalizePropDocument(SketcherDocument& OutDocument)
{
    for (const ModularControlDefinition& Control : OutDocument.ModularComponent.Controls)
    {
        const double NumericVal = (Control.Kind == ModularControlKind::Toggle)
            ? (Control.ToggleEnabled ? 1.0 : 0.0)
            : Control.NumericReading;
        OutDocument.Tree.Parameters.push_back({
            Control.Key,
            NumericVal,
            Control.Kind == ModularControlKind::Toggle ? 0.0 : Control.LowLimit,
            Control.Kind == ModularControlKind::Toggle ? 1.0 : Control.HighLimit,
            Control.Label,
        });
    }
    SyncModularColourChannelsToAppearance(OutDocument);
}

//------------------------------------------------------------------------------------------------------------------------
//                                               1. TETHERING WORKSTATION
//------------------------------------------------------------------------------------------------------------------------

bool BuildTetheringWorkstation(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double Dw = std::clamp(QueryModularScalar(Def, "DeskWidth", 1.48), 0.90, 2.40);
    const double Dd = std::clamp(QueryModularScalar(Def, "DeskDepth", 0.72), 0.50, 1.20);
    const double Dh = std::clamp(QueryModularScalar(Def, "DeskHeight", 0.78), 0.62, 1.05);
    const bool   CasesOn  = QueryModularToggle(Def, "FlightCasesEnabled", true);
    const bool   CablesOn = QueryModularToggle(Def, "CoiledCablesEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep studio tethering workstation desk, calibration laptop, Pelican cases & cables");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string MetalMat  = ModularColourMatcapName("DeskMetalColour");
    const std::string CaseMat   = ModularColourMatcapName("CasePolymerColour");
    const std::string ScreenMat = ModularColourMatcapName("TetherScreenColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeHardwareColour");
    const std::string RubberMat = ModularColourMatcapName("CableRubberColour");

    // Tabletop slab
    (void)Rec.Box(FromStudioCoords(0.0, Dh, 0.0), { Dw, Dd, 0.046 }, 0.014, "DeskTopSlab", MetalMat);

    // 4 twin-rod hairpin legs
    int LegIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sz : { -1.0, 1.0 })
        {
            const double Tx = Sx * (Dw * 0.44);
            const double Tz = Sz * (Dd * 0.40);
            const double Fx = Sx * (Dw * 0.49);
            const double Fz = Sz * (Dd * 0.46);
            (void)Rec.Cylinder(FromStudioCoords(Tx, Dh - 0.02, Tz), FromStudioCoords(Fx, 0.0, Fz), 0.009,
                               "HairpinLegOuter_" + std::to_string(LegIdx), MetalMat);
            (void)Rec.Cylinder(FromStudioCoords(Tx - Sx * 0.04, Dh - 0.02, Tz), FromStudioCoords(Fx, 0.0, Fz), 0.008,
                               "HairpinLegInner_" + std::to_string(LegIdx), MetalMat);
            ++LegIdx;
        }
    }

    // Angled calibration laptop + glowing tether screen + desktop accessory case
    (void)Rec.Box(FromStudioCoords(-0.12, Dh + 0.032, 0.02),  { 0.44, 0.30, 0.018 }, 0.008, "LaptopBase", MetalMat, -0.18);
    (void)Rec.Box(FromStudioCoords(-0.14, Dh + 0.155, -0.13), { 0.44, 0.016, 0.27 }, 0.004, "LaptopLid", MetalMat, -0.18, -0.20);
    (void)Rec.Box(FromStudioCoords(-0.135, Dh + 0.155, -0.118), { 0.40, 0.008, 0.236 }, 0.002, "LaptopTetherScreen", ScreenMat, -0.18, -0.20);
    (void)Rec.Box(FromStudioCoords(0.36, Dh + 0.048, 0.06), { 0.22, 0.16, 0.052 }, 0.012, "DeskDriveCase", CaseMat, 0.22);

    if (CasesOn)
    {
        const double Cx = Dw * 0.52 + 0.28;
        const double Cz = -0.12;
        (void)Rec.Box(FromStudioCoords(Cx, 0.18, Cz), { 0.68, 0.48, 0.36 }, 0.022, "FlightCaseMain", CaseMat, 0.15);
        for (int R = -2; R <= 2; ++R)
        {
            (void)Rec.Box(FromStudioCoords(Cx + static_cast<double>(R) * 0.11, 0.37, Cz), { 0.032, 0.42, 0.018 }, 0.004,
                          "FlightCaseRib_" + std::to_string(R + 3), MetalMat, 0.15);
        }
        (void)Rec.Box(FromStudioCoords(Cx - 0.44, 0.26, Cz - 0.22), { 0.32, 0.40, 0.52 }, 0.018, "FlightCaseUpright", CaseMat, -0.24);
        (void)Rec.Cylinder(FromStudioCoords(Cx - 0.44, 0.535, Cz - 0.29), FromStudioCoords(Cx - 0.44, 0.535, Cz - 0.15), 0.013,
                           "FlightCaseHandle", ChromeMat);
    }

    if (CablesOn)
    {
        const double Cx = -Dw * 0.48;
        const double Cz = 0.38;
        (void)Rec.CoiledCable(FromStudioCoords(Cx, 0.016, Cz), 0.26, 0.014, "CoiledPowerCable", RubberMat);
        (void)Rec.Cylinder(FromStudioCoords(Cx - 0.25, 0.014, Cz), FromStudioCoords(Cx - 1.05, 0.014, Cz - 0.58), 0.012,
                           "FloorCableLead", RubberMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                2. FLIGHT CASE CLUSTER
//------------------------------------------------------------------------------------------------------------------------

bool BuildFlightCaseCluster(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double Cw        = std::clamp(QueryModularScalar(Def, "CaseWidth", 0.68), 0.40, 1.10);
    const double Cd        = std::clamp(QueryModularScalar(Def, "CaseDepth", 0.48), 0.30, 0.80);
    const double Ch        = std::clamp(QueryModularScalar(Def, "CaseHeight", 0.36), 0.20, 0.60);
    const bool   UprightOn = QueryModularToggle(Def, "UprightCaseEnabled", true);
    const bool   CableOn   = QueryModularToggle(Def, "CoiledCableEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep Pelican hard flight case cluster with ribbed lid, upright trunk & coiled cable");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string CaseMat   = ModularColourMatcapName("CasePolymerColour");
    const std::string TrimMat   = ModularColourMatcapName("LatchTrimColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeHardwareColour");
    const std::string RubberMat = ModularColourMatcapName("CableRubberColour");

    (void)Rec.Box(FromStudioCoords(0.0, 0.5 * Ch, 0.0), { Cw, Cd, Ch }, 0.022, "PelicanMainCase", CaseMat, 0.14);
    for (int R = -2; R <= 2; ++R)
    {
        (void)Rec.Box(FromStudioCoords(static_cast<double>(R) * (Cw * 0.16), Ch + 0.010, 0.0),
                      { 0.034, Cd * 0.88, 0.018 }, 0.004, "CaseLidRib_" + std::to_string(R + 3), TrimMat, 0.14);
    }
    // Front butterfly latches
    for (const double Lx : { -0.28 * Cw, +0.28 * Cw })
    {
        (void)Rec.Box(FromStudioCoords(Lx, Ch * 0.68, 0.5 * Cd + 0.012), { 0.055, 0.022, 0.085 }, 0.004,
                      Lx < 0.0 ? "CaseLatchLeft" : "CaseLatchRight", TrimMat);
    }

    if (UprightOn)
    {
        (void)Rec.Box(FromStudioCoords(-0.46, 0.26, -0.22), { 0.32, 0.40, 0.52 }, 0.020, "UprightEquipmentCase", CaseMat, -0.24);
        (void)Rec.Cylinder(FromStudioCoords(-0.46, 0.535, -0.29), FromStudioCoords(-0.46, 0.535, -0.15), 0.014,
                           "UprightPullHandle", ChromeMat);
        (void)Rec.Cylinder(FromStudioCoords(-0.46, 0.515, -0.28), FromStudioCoords(-0.46, 0.535, -0.28), 0.010,
                           "UprightHandlePostA", ChromeMat);
        (void)Rec.Cylinder(FromStudioCoords(-0.46, 0.515, -0.16), FromStudioCoords(-0.46, 0.535, -0.16), 0.010,
                           "UprightHandlePostB", ChromeMat);
    }

    if (CableOn)
    {
        (void)Rec.CoiledCable(FromStudioCoords(0.46, 0.016, 0.28), 0.24, 0.014, "CoiledStageCable", RubberMat);
        (void)Rec.Cylinder(FromStudioCoords(0.22, 0.014, 0.28), FromStudioCoords(-0.52, 0.014, -0.30), 0.012,
                           "StageCableTail", RubberMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 3. STUDIO WIND FAN
//------------------------------------------------------------------------------------------------------------------------

bool BuildStudioWindFan(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double HubZ    = std::clamp(QueryModularScalar(Def, "StandHeight", 1.28), 0.90, 1.85);
    const double CageR   = std::clamp(QueryModularScalar(Def, "FanRadius", 0.52), 0.32, 0.72);
    const bool   GrilleOn = QueryModularToggle(Def, "GuardGrilleEnabled", true);
    const bool   CableOn  = QueryModularToggle(Def, "PowerCableEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep cinema studio wind blower fan with 4-leg stand, trunnion yoke, drum shroud & 5 blades");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string HousingMat = ModularColourMatcapName("FanHousingColour");
    const std::string BladeMat   = ModularColourMatcapName("FanBladeColour");
    const std::string ChromeMat  = ModularColourMatcapName("ChromeStandColour");
    const std::string DarkMat    = ModularColourMatcapName("MotorDarkColour");
    const std::string RubberMat  = ModularColourMatcapName("RubberFootColour");

    // 4-leg pedestal base + rubber feet
    (void)Rec.Box({ 0.0, 0.0, 0.12 }, { 0.22, 0.22, 0.09 }, 0.014, "PedestalHub", DarkMat);
    for (int L = 0; L < 4; ++L)
    {
        const double A  = (static_cast<double>(L) / 4.0) * TwoPiValue + 0.25 * PiValue;
        const double Ex = std::cos(A) * 0.44;
        const double Ey = std::sin(A) * 0.44;
        (void)Rec.Cylinder({ 0.0, 0.0, 0.12 }, { Ex, Ey, 0.065 }, 0.022, "PedestalLeg_" + std::to_string(L + 1), DarkMat);
        (void)Rec.Cylinder({ Ex, Ey, 0.0 }, { Ex, Ey, 0.068 }, 0.026, "PedestalFoot_" + std::to_string(L + 1), RubberMat);
    }

    // Telescoping chrome riser & locking collar
    const double YokeBottomZ = HubZ - CageR - 0.09;
    (void)Rec.Cylinder({ 0.0, 0.0, 0.15 }, { 0.0, 0.0, YokeBottomZ }, 0.028, "ChromeRiserPost", ChromeMat);
    (void)Rec.Cylinder({ 0.0, 0.0, YokeBottomZ - 0.06 }, { 0.0, 0.0, YokeBottomZ + 0.02 }, 0.038, "RiserLockCollar", DarkMat);

    // U-shaped trunnion stirrup yoke + side friction knobs
    const double YokeW = CageR + 0.085;
    (void)Rec.Box({ 0.0, 0.0, YokeBottomZ }, { 2.0 * YokeW + 0.044, 0.056, 0.042 }, 0.008, "YokeCrossbar", HousingMat);
    for (const double Sx : { -1.0, 1.0 })
    {
        const double ArmH = CageR + 0.10;
        (void)Rec.Box({ Sx * YokeW, 0.0, YokeBottomZ + 0.5 * ArmH }, { 0.044, 0.056, ArmH }, 0.008,
                      Sx < 0.0 ? "YokeArmLeft" : "YokeArmRight", HousingMat);
        (void)Rec.Cylinder({ Sx * (YokeW - 0.02), 0.0, HubZ }, { Sx * (YokeW + 0.06), 0.0, HubZ }, 0.040,
                           Sx < 0.0 ? "YokeKnobLeft" : "YokeKnobRight", DarkMat);
    }

    // Hollow cylindrical drum shroud (front optical blow axis = -Y, matching studio equipment convention)
    constexpr double HalfD = 0.18;
    (void)Rec.Tube({ 0.0, -HalfD, HubZ }, { 0.0, +HalfD, HubZ }, CageR, CageR - 0.028, "FanDrumShroud", HousingMat);

    // Rear electric motor barrel & junction box
    (void)Rec.Cylinder({ 0.0, +HalfD + 0.24, HubZ }, { 0.0, -0.04, HubZ }, 0.11, "FanDriveMotor", DarkMat);
    (void)Rec.Box({ 0.0, +HalfD + 0.14, HubZ - 0.15 }, { 0.14, 0.12, 0.11 }, 0.010, "MotorJunctionBox", DarkMat);

    // Chrome aerodynamic nose cone + 5 pitched fan blades
    (void)Rec.Cylinder({ 0.0, -0.02, HubZ }, { 0.0, -0.10, HubZ }, 0.068, "FanSpinnerHub", ChromeMat);
    constexpr int BladeCount = 5;
    for (int K = 0; K < BladeCount; ++K)
    {
        const double Ang = (static_cast<double>(K) / BladeCount) * TwoPiValue;
        const double BladeLen = CageR * 0.78;
        const double MidR = 0.07 + 0.5 * BladeLen;
        const Vector3 Center { std::cos(Ang) * MidR, -0.01, HubZ + std::sin(Ang) * MidR };
        const Vector3 Radial { std::cos(Ang), 0.0, std::sin(Ang) };
        const Vector3 Tang   { -std::sin(Ang) * 0.90, 0.43, std::cos(Ang) * 0.90 };
        const OrthonormalBasis BladeBasis = ConstructBasisFromAxes(Center, Radial, Tang);
        SketcherDrawingRequest BReq {};
        BReq.Kind            = SketcherDrawingCategory::Rectangle;
        BReq.PlaneCondition  = true;
        BReq.Plane           = BladeBasis;
        BReq.CentreCondition = true;
        BReq.FillCondition   = true;
        BReq.Points          = { { 0.0, 0.0 }, { 0.5 * BladeLen, 0.075 } };
        if (Rec.Record(DrawSketcherSketch(Doc, BReq), "FanBladeSketch"))
        {
            const std::string Sk = Rec.LatestStepLabel();
            if (Rec.Record(ExtrudeSketcherSketch(Doc, Sk, 0.012, Rec.SeparateCombination(), {}), "FanBladeExtrude"))
            {
                Rec.StyleBody(Rec.LatestBodyKey(), "FanBlade_" + std::to_string(K + 1), BladeMat);
            }
        }
    }

    // Optional front & rear concentric safety guard rings + radial struts
    if (GrilleOn)
    {
        for (const double YFace : { -HalfD - 0.018, +HalfD + 0.018 })
        {
            for (const double Rs : { 0.42, 0.72, 0.96 })
            {
                (void)Rec.Tube({ 0.0, YFace - 0.005, HubZ }, { 0.0, YFace + 0.005, HubZ },
                               CageR * Rs, CageR * Rs - 0.010, "GuardRing", ChromeMat);
            }
            for (int S = 0; S < 4; ++S)
            {
                const double A = (static_cast<double>(S) / 4.0) * PiValue;
                (void)Rec.Cylinder(
                    { -std::cos(A) * CageR, YFace, HubZ - std::sin(A) * CageR },
                    { +std::cos(A) * CageR, YFace, HubZ + std::sin(A) * CageR },
                    0.006, "GuardStrut", ChromeMat);
            }
        }
    }

    if (CableOn)
    {
        (void)Rec.CoiledCable({ 0.20, +0.58, 0.014 }, 0.22, 0.012, "FanPowerCable", RubberMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 4. STUDIO CUTTER FLAG
//------------------------------------------------------------------------------------------------------------------------

bool BuildStudioCutterFlag(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double Fw = std::clamp(QueryModularScalar(Def, "FlagWidth", 1.55), 0.60, 2.60);
    const double Fh = std::clamp(QueryModularScalar(Def, "FlagHeight", 1.85), 0.60, 2.80);
    const double Sh = std::clamp(QueryModularScalar(Def, "StandHeight", 2.65), 1.40, 3.80);

    InitializePropDocument(Doc, Def, "SolidArc B-rep studio Duvetyne light-cutter flag in chrome perimeter frame on C-stand");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string FlagMat   = ModularColourMatcapName("FlagFabricColour");
    const std::string ChromeMat = ModularColourMatcapName("FrameChromeColour");
    const std::string DarkMat   = ModularColourMatcapName("StandBaseColour");

    // 3-leg C-stand base + riser + grip knuckle
    for (int L = 0; L < 3; ++L)
    {
        const double A = (static_cast<double>(L) / 3.0) * TwoPiValue + 0.4;
        (void)Rec.Cylinder({ 0.0, 0.0, 0.34 - 0.04 * L }, { std::cos(A) * 0.52, std::sin(A) * 0.52, 0.02 }, 0.015,
                           "CStandLeg_" + std::to_string(L + 1), DarkMat);
    }
    const double FlagCenterZ = std::max(0.5 * Fh + 0.35, Sh - 0.5 * Fh);
    (void)Rec.Cylinder({ 0.0, 0.0, 0.04 }, { 0.0, 0.0, FlagCenterZ - 0.5 * Fh + 0.06 }, 0.024, "CStandRiser", ChromeMat);
    (void)Rec.Cylinder({ -0.05, 0.0, FlagCenterZ - 0.5 * Fh + 0.04 }, { +0.05, 0.0, FlagCenterZ - 0.5 * Fh + 0.04 }, 0.036,
                       "GripHeadKnuckle", DarkMat);

    // Duvetyne fabric panel + chrome top/bottom/side frame rails
    (void)Rec.Box({ 0.0, 0.0, FlagCenterZ }, { 0.026, Fw, Fh }, 0.004, "FlagDuvetynePanel", FlagMat);
    (void)Rec.Box({ 0.0, 0.0, FlagCenterZ + 0.5 * Fh + 0.014 }, { 0.034, Fw + 0.04, 0.028 }, 0.004, "FlagTopRail", ChromeMat);
    (void)Rec.Box({ 0.0, 0.0, FlagCenterZ - 0.5 * Fh - 0.014 }, { 0.034, Fw + 0.04, 0.028 }, 0.004, "FlagBottomRail", ChromeMat);
    (void)Rec.Box({ 0.0, -0.5 * Fw - 0.014, FlagCenterZ }, { 0.034, 0.028, Fh + 0.056 }, 0.004, "FlagSideRailA", ChromeMat);
    (void)Rec.Box({ 0.0, +0.5 * Fw + 0.014, FlagCenterZ }, { 0.034, 0.028, Fh + 0.056 }, 0.004, "FlagSideRailB", ChromeMat);

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 5. HYDRAULIC CAR LIFT
//------------------------------------------------------------------------------------------------------------------------

bool BuildHydraulicCarLift(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double LiftH   = std::clamp(QueryModularScalar(Def, "LiftHeight", 2.12), 0.35, 2.75);
    const double PostH   = std::clamp(QueryModularScalar(Def, "PostHeight", 3.85), 3.10, 4.80);
    const double DeckLen = std::clamp(QueryModularScalar(Def, "DeckLength", 4.75), 3.80, 5.80);
    const double DeckW   = std::clamp(QueryModularScalar(Def, "DeckWidth", 2.48), 2.10, 3.10);
    const bool   RampsOn = QueryModularToggle(Def, "ApproachRampsEnabled", true);
    const bool   JackOn  = QueryModularToggle(Def, "BridgeJackEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep 4-post motorsport hydraulic car lift with chrome rams, runways, curbs & pump unit");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string PostMat   = ModularColourMatcapName("PostSteelColour");
    const std::string YellowMat = ModularColourMatcapName("SafetyYellowColour");
    const std::string RedMat    = ModularColourMatcapName("PumpRedColour");
    const std::string ChromeMat = ModularColourMatcapName("HydraulicChromeColour");
    const std::string DarkMat   = ModularColourMatcapName("BasePadDarkColour");

    const double PostX = DeckLen * 0.44;
    const double PostY = DeckW * 0.54;

    // Floor base pad & yellow hazard curbs
    (void)Rec.Box({ 0.0, 0.0, 0.012 }, { DeckLen * 1.12, DeckW * 1.36, 0.024 }, 0.015, "LiftFloorPad", DarkMat);
    (void)Rec.Box({ 0.0, +(PostY + 0.18), 0.016 }, { DeckLen * 1.12, 0.16, 0.020 }, 0.006, "HazardStripA", YellowMat);
    (void)Rec.Box({ 0.0, -(PostY + 0.18), 0.016 }, { DeckLen * 1.12, 0.16, 0.020 }, 0.006, "HazardStripB", YellowMat);

    // 4 square columns, baseplates, chrome hydraulic cylinders & sliding carriages
    int PostIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Px = Sx * PostX;
            const double Py = Sy * PostY;
            (void)Rec.Box({ Px, Py, 0.050 }, { 0.44, 0.44, 0.10 }, 0.014, "PostBasePlate_" + std::to_string(PostIdx), YellowMat);
            (void)Rec.Box({ Px, Py, 0.5 * PostH }, { 0.22, 0.24, PostH }, 0.012, "LiftColumn_" + std::to_string(PostIdx), PostMat);
            (void)Rec.Cylinder({ Px - Sx * 0.11, Py, 0.12 }, { Px - Sx * 0.11, Py, LiftH + 0.12 }, 0.036,
                               "HydraulicRam_" + std::to_string(PostIdx), ChromeMat);
            (void)Rec.Box({ Px, Py, LiftH - 0.06 }, { 0.32, 0.34, 0.44 }, 0.012, "LockCarriage_" + std::to_string(PostIdx), YellowMat);
            ++PostIdx;
        }
        (void)Rec.Box({ Sx * PostX, 0.0, PostH - 0.10 }, { 0.20, 2.0 * PostY + 0.24, 0.24 }, 0.010,
                      Sx < 0.0 ? "TopCrossbeamLeft" : "TopCrossbeamRight", PostMat);
        (void)Rec.Box({ Sx * PostX, 0.0, LiftH - 0.12 }, { 0.24, 2.0 * PostY + 0.16, 0.22 }, 0.010,
                      Sx < 0.0 ? "LiftCrossbeamLeft" : "LiftCrossbeamRight", YellowMat);
    }

    // Hydraulic power pack & electric drive cylinder mounted on front-right post
    (void)Rec.Box({ PostX + 0.22, -PostY, 1.35 }, { 0.28, 0.28, 0.56 }, 0.016, "HydraulicPumpBox", RedMat);
    (void)Rec.Cylinder({ PostX + 0.22, -PostY, 1.65 }, { PostX + 0.22, -PostY, 2.02 }, 0.080, "HydraulicMotor", DarkMat);

    // Twin drive-on runways, safety curbs, wheel chocks & approach ramps
    constexpr double TrackY = 0.78;
    for (const double Sy : { -1.0, 1.0 })
    {
        const char* Tag = (Sy < 0.0) ? "A" : "B";
        (void)Rec.Box({ 0.0, Sy * TrackY, LiftH - 0.05 }, { DeckLen, 0.64, 0.10 }, 0.010, std::string("LiftRunway_") + Tag, PostMat);
        (void)Rec.Box({ 0.0, Sy * (TrackY + 0.31), LiftH + 0.025 }, { DeckLen * 0.98, 0.050, 0.064 }, 0.006,
                      std::string("RunwayCurb_") + Tag, YellowMat);
        (void)Rec.Box({ +0.47 * DeckLen, Sy * TrackY, LiftH + 0.06 }, { 0.12, 0.52, 0.12 }, 0.008,
                      std::string("WheelChock_") + Tag, RedMat);
        if (RampsOn)
        {
            (void)Rec.Box({ -0.5 * DeckLen - 0.34, Sy * TrackY, LiftH - 0.18 }, { 0.76, 0.58, 0.070 }, 0.008,
                          std::string("ApproachRamp_") + Tag, YellowMat, 0.0, 0.0, 0.38);
        }
    }

    if (JackOn)
    {
        (void)Rec.Box({ 0.35, 0.0, LiftH - 0.08 }, { 0.84, 2.0 * (TrackY - 0.28), 0.08 }, 0.008, "RollingBridgeJack", RedMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 6. ROLLING TOOL CHEST
//------------------------------------------------------------------------------------------------------------------------

bool BuildRollingToolChest(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double W      = std::clamp(QueryModularScalar(Def, "ChestWidth", 1.86), 1.10, 2.60);
    const double D      = std::clamp(QueryModularScalar(Def, "ChestDepth", 0.68), 0.45, 1.00);
    const double BaseH  = std::clamp(QueryModularScalar(Def, "BaseHeight", 0.96), 0.72, 1.25);
    const bool   TopOn  = QueryModularToggle(Def, "TopChestEnabled", true);
    const bool   ToolOn = QueryModularToggle(Def, "ToolsOnTopEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep double-bank 10-drawer cherry-red rolling mechanic tool chest + top chest & tools");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string RedMat    = ModularColourMatcapName("CabinetRedColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeTrimColour");
    const std::string RubberMat = ModularColourMatcapName("RubberMatColour");
    const std::string DarkMat   = ModularColourMatcapName("DarkSteelColour");

    // Main double-bank cabinet body + top rubber mat
    (void)Rec.Box({ 0.0, 0.0, 0.14 + 0.5 * (BaseH - 0.14) }, { W, D, BaseH - 0.14 }, 0.018, "CabinetMainBody", RedMat);
    (void)Rec.Box({ 0.0, 0.0, BaseH + 0.015 }, { W * 0.98, D * 0.96, 0.030 }, 0.008, "CabinetTopMat", RubberMat);

    // 4 heavy-duty rubber swivel casters + chrome brackets
    int CIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Cx = Sx * (W * 0.43), Cy = Sy * (D * 0.38);
            (void)Rec.Cylinder({ Cx, Cy, 0.0 }, { Cx, Cy, 0.12 }, 0.060, "CasterWheel_" + std::to_string(CIdx), RubberMat);
            (void)Rec.Box({ Cx, Cy, 0.13 }, { 0.08, 0.08, 0.045 }, 0.004, "CasterFork_" + std::to_string(CIdx), ChromeMat);
            ++CIdx;
        }
    }

    // Chrome side push handle
    (void)Rec.Cylinder({ W * 0.55, -D * 0.36, BaseH - 0.06 }, { W * 0.55, +D * 0.36, BaseH - 0.06 }, 0.018, "SidePushBar", ChromeMat);
    for (const double Sy : { -1.0, 1.0 })
    {
        (void)Rec.Cylinder({ W * 0.50, Sy * D * 0.36, BaseH - 0.06 }, { W * 0.55, Sy * D * 0.36, BaseH - 0.06 }, 0.014,
                           Sy < 0.0 ? "PushBarStandoffA" : "PushBarStandoffB", ChromeMat);
    }

    // 10 recessed chrome drawer pulls on front (-Y)
    int PullIdx = 1;
    for (const double ColX : { -0.24 * W, +0.24 * W })
    {
        for (int Dr = 0; Dr < 5; ++Dr)
        {
            const double Dz = 0.24 + static_cast<double>(Dr) * ((BaseH - 0.32) / 4.2);
            (void)Rec.Box({ ColX, -0.5 * D - 0.014, Dz }, { W * 0.41, 0.028, 0.028 }, 0.005,
                          "DrawerPull_" + std::to_string(PullIdx++), ChromeMat);
        }
    }

    if (TopOn)
    {
        (void)Rec.Box({ -0.23 * W, +0.02, BaseH + 0.27 }, { 0.49 * W, 0.58, 0.50 }, 0.016, "TopChestBody", RedMat);
        for (int Dr = 0; Dr < 3; ++Dr)
        {
            (void)Rec.Box({ -0.23 * W, -0.275, BaseH + 0.11 + static_cast<double>(Dr) * 0.11 }, { 0.42 * W, 0.024, 0.024 }, 0.004,
                          "TopDrawerPull_" + std::to_string(Dr + 1), ChromeMat);
        }
        (void)Rec.Box({ -0.23 * W, +0.08, BaseH + 0.56 }, { 0.50 * W, 0.56, 0.048 }, 0.010, "TopChestLid", RedMat, 0.0, -0.32);
    }

    if (ToolOn)
    {
        (void)Rec.Box({ 0.20 * W, -0.04, BaseH + 0.055 }, { 0.48, 0.28, 0.050 }, 0.008, "SocketTray", DarkMat);
        for (int Sk = 0; Sk < 7; ++Sk)
        {
            const double Sx = 0.10 * W + static_cast<double>(Sk) * 0.058;
            (void)Rec.Cylinder({ Sx, -0.04, BaseH + 0.08 }, { Sx, -0.04, BaseH + 0.14 }, 0.014,
                               "ChromeSocket_" + std::to_string(Sk + 1), ChromeMat);
        }
        (void)Rec.Box({ 0.36 * W, +0.08, BaseH + 0.08 }, { 0.22, 0.084, 0.084 }, 0.012, "ImpactWrenchBody", RedMat, 0.42);
        (void)Rec.Box({ 0.41 * W, +0.11, BaseH + 0.08 }, { 0.11, 0.056, 0.056 }, 0.008, "ImpactWrenchAnvil", ChromeMat, 0.42);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  7. SERVICE TOOL CART
//------------------------------------------------------------------------------------------------------------------------

bool BuildServiceToolCart(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double W        = std::clamp(QueryModularScalar(Def, "CartWidth", 1.55), 0.90, 2.20);
    const double D        = std::clamp(QueryModularScalar(Def, "CartDepth", 0.72), 0.48, 1.10);
    const double H        = std::clamp(QueryModularScalar(Def, "CartHeight", 0.94), 0.72, 1.25);
    const bool   SlicksOn = QueryModularToggle(Def, "SpareSlicksEnabled", true);
    const bool   JugOn    = QueryModularToggle(Def, "OilJugEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep 2-shelf chrome service cart with top red toolboxes, spare racing slicks & oil jug");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string ChromeMat = ModularColourMatcapName("CartChromeColour");
    const std::string RedMat    = ModularColourMatcapName("ToolboxRedColour");
    const std::string RubberMat = ModularColourMatcapName("TyreRubberColour");
    const std::string RimMat    = ModularColourMatcapName("RimAlloyColour");
    const std::string JugMat    = ModularColourMatcapName("OilJugSilverColour");

    // Lower & upper steel trays
    (void)Rec.Box({ 0.0, 0.0, 0.20 }, { W, D, 0.050 }, 0.014, "CartLowerDeck", ChromeMat);
    (void)Rec.Box({ 0.0, 0.0, H },    { W, D, 0.056 }, 0.014, "CartUpperDeck", ChromeMat);

    // 4 tubular corner posts + rubber casters
    int PIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            const double Cx = Sx * (W * 0.47), Cy = Sy * (D * 0.45);
            (void)Rec.Cylinder({ Cx, Cy, 0.12 }, { Cx, Cy, H }, 0.022, "CartUpright_" + std::to_string(PIdx), ChromeMat);
            (void)Rec.Cylinder({ Cx, Cy, 0.0 },  { Cx, Cy, 0.12 }, 0.048, "CartCaster_" + std::to_string(PIdx), RubberMat);
            ++PIdx;
        }
    }
    (void)Rec.Cylinder({ W * 0.54, -D * 0.38, H + 0.08 }, { W * 0.54, +D * 0.38, H + 0.08 }, 0.018, "CartPushHandle", ChromeMat);

    // Top deck red 4-drawer chest + compact side toolbox
    (void)Rec.Box({ 0.22, 0.0, H + 0.28 }, { 0.96, 0.62, 0.52 }, 0.016, "CartTopChest", RedMat);
    for (int Dr = 0; Dr < 4; ++Dr)
    {
        (void)Rec.Box({ 0.22, -0.322, H + 0.10 + static_cast<double>(Dr) * 0.115 }, { 0.84, 0.028, 0.028 }, 0.004,
                      "CartChestPull_" + std::to_string(Dr + 1), ChromeMat);
    }
    (void)Rec.Box({ -0.48, -0.02, H + 0.16 }, { 0.48, 0.52, 0.28 }, 0.014, "CartMiniToolbox", RedMat);
    (void)Rec.Box({ -0.48, -0.288, H + 0.16 }, { 0.38, 0.028, 0.028 }, 0.004, "CartMiniPull", ChromeMat);

    // Optional stacked spare racing slicks on lower deck
    if (SlicksOn)
    {
        for (int Tr = 0; Tr < 2; ++Tr)
        {
            const double Z0 = 0.23 + static_cast<double>(Tr) * 0.22;
            (void)Rec.Tube({ -0.24, 0.0, Z0 }, { -0.24, 0.0, Z0 + 0.20 }, 0.31, 0.17, "CartSpareTyre_" + std::to_string(Tr + 1), RubberMat);
            (void)Rec.Cylinder({ -0.24, 0.0, Z0 + 0.03 }, { -0.24, 0.0, Z0 + 0.18 }, 0.168, "CartSpareRim_" + std::to_string(Tr + 1), RimMat);
        }
    }

    // Optional pit oil jug beside cart
    if (JugOn)
    {
        (void)Rec.Box({ W * 0.5 + 0.28, -0.08, 0.22 }, { 0.26, 0.36, 0.44 }, 0.024, "OilJugBody", JugMat, -0.25);
        (void)Rec.Cylinder({ W * 0.5 + 0.28, -0.02, 0.44 }, { W * 0.5 + 0.28, -0.02, 0.50 }, 0.038, "OilJugCap", RedMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 8. MECHANICS WORKBENCH
//------------------------------------------------------------------------------------------------------------------------

bool BuildMechanicsWorkbench(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double W        = std::clamp(QueryModularScalar(Def, "BenchWidth", 2.25), 1.40, 3.20);
    const double D        = std::clamp(QueryModularScalar(Def, "BenchDepth", 0.82), 0.55, 1.20);
    const double H        = std::clamp(QueryModularScalar(Def, "BenchHeight", 0.94), 0.78, 1.15);
    const bool   PegOn    = QueryModularToggle(Def, "PegboardEnabled", true);
    const bool   ViseOn   = QueryModularToggle(Def, "BenchViseEnabled", true);
    const bool   DrumOn   = QueryModularToggle(Def, "OilDrumEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep butcher-block mechanic workbench with pegboard, LED lamp, bench vise & oil drum");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string TimberMat = ModularColourMatcapName("TimberTopColour");
    const std::string SteelMat  = ModularColourMatcapName("FrameSteelColour");
    const std::string PanelMat  = ModularColourMatcapName("PegboardGreyColour");
    const std::string RedMat    = ModularColourMatcapName("ToolRedColour");
    const std::string YellowMat = ModularColourMatcapName("SafetyYellowColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeToolColour");
    const std::string LedMat    = ModularColourMatcapName("TaskLampLedColour");

    // Butcher-block top, lower shelf, 4 corner steel legs
    (void)Rec.Box({ 0.0, 0.0, H },    { W, D, 0.072 }, 0.012, "WorkbenchTimberTop", TimberMat);
    (void)Rec.Box({ 0.0, 0.0, 0.24 }, { W * 0.96, D * 0.90, 0.044 }, 0.008, "WorkbenchLowerShelf", PanelMat);
    int LegIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            (void)Rec.Box({ Sx * (W * 0.47), Sy * (D * 0.44), 0.5 * H }, { 0.064, 0.064, H }, 0.006,
                          "WorkbenchLeg_" + std::to_string(LegIdx++), SteelMat);
        }
    }

    if (PegOn)
    {
        for (const double Sx : { -1.0, 1.0 })
        {
            (void)Rec.Box({ Sx * (W * 0.47), +D * 0.44, H + 0.55 }, { 0.052, 0.052, 1.10 }, 0.005,
                          Sx < 0.0 ? "PegboardPostLeft" : "PegboardPostRight", SteelMat);
        }
        (void)Rec.Box({ 0.0, +D * 0.43, H + 0.54 }, { W * 0.94, 0.036, 0.92 }, 0.008, "PegboardBackPanel", PanelMat);
        (void)Rec.Box({ 0.0, +D * 0.22, H + 1.06 }, { W * 0.92, 0.28, 0.070 }, 0.008, "TaskLampCanopy", SteelMat);
        (void)Rec.Box({ 0.0, +D * 0.22, H + 1.015 }, { W * 0.84, 0.14, 0.022 }, 0.004, "TaskLampLedDiffuser", LedMat);

        // Hanging wrenches & screwdrivers
        for (int Wr = 0; Wr < 8; ++Wr)
        {
            const double Wx  = -0.78 + static_cast<double>(Wr) * 0.13;
            const double Len = 0.22 + static_cast<double>(Wr % 4) * 0.06;
            (void)Rec.Box({ Wx, +D * 0.39, H + 0.62 - 0.35 * Len }, { 0.030, 0.020, Len }, 0.004,
                          "PegWrench_" + std::to_string(Wr + 1), ChromeMat);
        }
        for (int Sd = 0; Sd < 5; ++Sd)
        {
            const double Sx = 0.35 + static_cast<double>(Sd) * 0.11;
            (void)Rec.Box({ Sx, +D * 0.39, H + 0.72 }, { 0.036, 0.036, 0.12 }, 0.008,
                          "ScrewdriverHandle_" + std::to_string(Sd + 1), RedMat);
            (void)Rec.Cylinder({ Sx, +D * 0.39, H + 0.66 }, { Sx, +D * 0.39, H + 0.46 }, 0.007,
                               "ScrewdriverShaft_" + std::to_string(Sd + 1), ChromeMat);
        }
    }

    if (ViseOn)
    {
        (void)Rec.Box({ -W * 0.36, -D * 0.32, H + 0.12 }, { 0.22, 0.28, 0.18 }, 0.014, "BenchViseBody", RedMat);
        (void)Rec.Cylinder({ -W * 0.36 - 0.16, -D * 0.48, H + 0.11 }, { -W * 0.36 + 0.16, -D * 0.48, H + 0.11 }, 0.012,
                           "BenchViseHandle", ChromeMat);
    }

    // Portable red hand toolbox on bench top
    (void)Rec.Box({ 0.52, -0.05, H + 0.16 }, { 0.56, 0.32, 0.26 }, 0.014, "BenchToolbox", RedMat, -0.18);
    (void)Rec.Cylinder({ 0.42, -0.05, H + 0.32 }, { 0.62, -0.05, H + 0.32 }, 0.012, "BenchToolboxHandle", ChromeMat);

    // Optional striped 55-gallon steel oil drum beside bench
    if (DrumOn)
    {
        const double Dx = -0.5 * W - 0.42;
        (void)Rec.Cylinder({ Dx, +0.05, 0.0 }, { Dx, +0.05, 0.88 }, 0.29, "OilDrumBody", RedMat);
        (void)Rec.Tube({ Dx, +0.05, 0.28 }, { Dx, +0.05, 0.32 }, 0.306, 0.288, "OilDrumBandLow", YellowMat);
        (void)Rec.Tube({ Dx, +0.05, 0.58 }, { Dx, +0.05, 0.62 }, 0.306, 0.288, "OilDrumBandHigh", YellowMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                9. AIR COMPRESSOR RIG
//------------------------------------------------------------------------------------------------------------------------

bool BuildAirCompressorRig(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double TankH     = std::clamp(QueryModularScalar(Def, "TankHeight", 1.48), 1.05, 1.90);
    const double TankR     = std::clamp(QueryModularScalar(Def, "TankRadius", 0.28), 0.20, 0.38);
    const bool   WeldOn    = QueryModularToggle(Def, "WeldingCartEnabled", true);
    const bool   HoseOn    = QueryModularToggle(Def, "CoiledHoseEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep 80-gallon vertical industrial air compressor with twin-bottle gas welding cart");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string RedMat    = ModularColourMatcapName("TankRedColour");
    const std::string BlueMat   = ModularColourMatcapName("GasBlueColour");
    const std::string YellowMat = ModularColourMatcapName("SafetyYellowColour");
    const std::string DarkMat   = ModularColourMatcapName("FrameDarkColour");
    const std::string GreyMat   = ModularColourMatcapName("PumpGreyColour");
    const std::string ChromeMat = ModularColourMatcapName("ValveChromeColour");

    // Vertical pressure vessel revolved with hemispherical top dome
    std::vector<Vector2> TankProfile {};
    TankProfile.push_back({ 0.0, 0.14 });
    TankProfile.push_back({ TankR, 0.14 });
    TankProfile.push_back({ TankR, TankH });
    for (int I = 1; I <= 8; ++I)
    {
        const double A = (static_cast<double>(I) / 8.0) * (0.5 * PiValue);
        TankProfile.push_back({ std::max(0.0, TankR * std::cos(A)), TankH + TankR * std::sin(A) });
    }
    (void)Rec.RevolveProfileZ({ -0.35, 0.0, 0.0 }, TankProfile, "CompressorTank", RedMat);

    // Heavy skid base, top mounting deck, electric motor drum, twin-cylinder head & gauge
    (void)Rec.Box({ -0.35, 0.0, 0.07 }, { 0.68, 0.68, 0.14 }, 0.016, "CompressorSkidBase", DarkMat);
    (void)Rec.Box({ -0.35, 0.0, TankH + TankR }, { 0.64, 0.44, 0.050 }, 0.012, "CompressorMotorPlate", DarkMat);
    (void)Rec.Cylinder({ -0.52, 0.0, TankH + TankR + 0.12 }, { -0.26, 0.0, TankH + TankR + 0.12 }, 0.11, "CompressorMotor", GreyMat);
    (void)Rec.Box({ -0.14, 0.0, TankH + TankR + 0.18 }, { 0.22, 0.22, 0.30 }, 0.012, "CompressorPumpHead", DarkMat);
    (void)Rec.Cylinder({ -0.06, -0.12, 1.32 }, { +0.06, -0.12, 1.32 }, 0.042, "PressureGauge", ChromeMat);

    if (HoseOn)
    {
        for (int C = 0; C < 5; ++C)
        {
            const double Cz = 0.72 + static_cast<double>(C) * 0.07;
            (void)Rec.CoiledCable({ -0.04, -0.18, Cz }, 0.11, 0.015, "AirHoseCoil_" + std::to_string(C + 1), YellowMat);
        }
    }

    if (WeldOn)
    {
        (void)Rec.Box({ 0.52, 0.0, 0.04 }, { 0.64, 0.48, 0.050 }, 0.012, "WeldingCartBase", DarkMat);
        (void)Rec.Cylinder({ 0.22, +0.18, 0.06 }, { 0.22, +0.18, 1.38 }, 0.018, "WeldingFrameLeft", DarkMat);
        (void)Rec.Cylinder({ 0.82, +0.18, 0.06 }, { 0.82, +0.18, 1.38 }, 0.018, "WeldingFrameRight", DarkMat);
        (void)Rec.Cylinder({ 0.22, +0.18, 1.38 }, { 0.82, +0.18, 1.38 }, 0.018, "WeldingFrameTop", DarkMat);

        // Oxygen (blue) + Acetylene (yellow) gas bottles with domed tops & valves
        const auto BuildBottle = [&](double Bx, double TopZ, double Rad, const std::string& Name, const std::string& Mat)
        {
            std::vector<Vector2> Prof {};
            Prof.push_back({ 0.0, 0.06 });
            Prof.push_back({ Rad, 0.06 });
            Prof.push_back({ Rad, TopZ });
            for (int I = 1; I <= 6; ++I)
            {
                const double A = (static_cast<double>(I) / 6.0) * (0.5 * PiValue);
                Prof.push_back({ std::max(0.0, Rad * std::cos(A)), TopZ + Rad * std::sin(A) });
            }
            (void)Rec.RevolveProfileZ({ Bx, -0.02, 0.0 }, Prof, Name, Mat);
            (void)Rec.Cylinder({ Bx, -0.02, TopZ + Rad - 0.01 }, { Bx, -0.02, TopZ + Rad + 0.12 }, 0.028, Name + "Valve", ChromeMat);
        };
        BuildBottle(0.38, 1.42, 0.115, "OxygenBottle", BlueMat);
        BuildBottle(0.66, 1.34, 0.110, "AcetyleneBottle", YellowMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 10. RACING TIRE RACK
//------------------------------------------------------------------------------------------------------------------------

bool BuildRacingTireRack(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double Rw        = std::clamp(QueryModularScalar(Def, "RackWidth", 2.40), 1.40, 3.40);
    const double Rh        = std::clamp(QueryModularScalar(Def, "RackHeight", 1.95), 1.40, 2.60);
    const int    PerTier   = std::clamp(QueryModularInteger(Def, "TiresPerTier", 5), 2, 7);
    const bool   JackOn    = QueryModularToggle(Def, "FloorJackEnabled", true);
    const bool   StandsOn  = QueryModularToggle(Def, "JackStandsEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep 2-tier motorsport slick tire rack with floor trolley jack & pyramid jack stands");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string FrameMat  = ModularColourMatcapName("RackSteelColour");
    const std::string YellowMat = ModularColourMatcapName("SafetyYellowColour");
    const std::string TyreMat   = ModularColourMatcapName("TyreRubberColour");
    const std::string RimMat    = ModularColourMatcapName("RimAlloyColour");
    const std::string RedMat    = ModularColourMatcapName("FloorJackRedColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeHandleColour");

    int UIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            (void)Rec.Cylinder({ Sx * 0.5 * Rw, Sy * 0.34, 0.0 }, { Sx * 0.5 * Rw, Sy * 0.34, Rh }, 0.026,
                               "RackUpright_" + std::to_string(UIdx++), FrameMat);
        }
    }

    const std::array<double, 2> TierHeights = { 0.55, 0.55 + (Rh - 0.55) * 0.59 };
    int TyreIdx = 1;
    for (int Tier = 0; Tier < 2; ++Tier)
    {
        const double Tz = TierHeights[Tier];
        (void)Rec.Box({ 0.0, -0.28, Tz }, { Rw, 0.070, 0.070 }, 0.008, "RackBeamFront_" + std::to_string(Tier + 1), YellowMat);
        (void)Rec.Box({ 0.0, +0.28, Tz }, { Rw, 0.070, 0.070 }, 0.008, "RackBeamRear_" + std::to_string(Tier + 1), YellowMat);

        const double Span = Rw - 0.42;
        for (int T = 0; T < PerTier; ++T)
        {
            const double Frac = (PerTier > 1) ? (static_cast<double>(T) / static_cast<double>(PerTier - 1) - 0.5) : 0.0;
            const double Tx   = Frac * Span;
            (void)Rec.Tube({ Tx - 0.155, 0.0, Tz + 0.34 }, { Tx + 0.155, 0.0, Tz + 0.34 }, 0.34, 0.18,
                           "RacingSlick_" + std::to_string(TyreIdx), TyreMat);
            (void)Rec.Cylinder({ Tx - 0.165, 0.0, Tz + 0.34 }, { Tx + 0.165, 0.0, Tz + 0.34 }, 0.178,
                               "RacingRim_" + std::to_string(TyreIdx), RimMat);
            ++TyreIdx;
        }
    }

    if (JackOn)
    {
        (void)Rec.Box(FromStudioCoords(-0.45, 0.08, 0.92), { 0.72, 0.36, 0.12 }, 0.016, "FloorTrolleyJack", RedMat, 0.32);
        (void)Rec.Cylinder(FromStudioCoords(-0.75, 0.12, 1.02), FromStudioCoords(-1.35, 0.95, 1.25), 0.018, "FloorJackHandle", ChromeMat);
    }

    if (StandsOn)
    {
        int JsIdx = 1;
        for (const double Jx : { 0.42, 0.86 })
        {
            (void)Rec.RevolveProfileZ(
                FromStudioCoords(Jx, 0.0, 0.88),
                { { 0.0, 0.0 }, { 0.14, 0.0 }, { 0.048, 0.36 }, { 0.0, 0.36 } },
                "JackStandBase_" + std::to_string(JsIdx), YellowMat);
            (void)Rec.Box(FromStudioCoords(Jx, 0.38, 0.88), { 0.12, 0.08, 0.05 }, 0.006,
                          "JackStandSaddle_" + std::to_string(JsIdx), FrameMat);
            ++JsIdx;
        }
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                11. DIAGNOSTIC CABINET
//------------------------------------------------------------------------------------------------------------------------

bool BuildDiagnosticCabinet(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double W       = std::clamp(QueryModularScalar(Def, "CabinetWidth", 1.16), 0.70, 1.80);
    const double D       = std::clamp(QueryModularScalar(Def, "CabinetDepth", 0.84), 0.50, 1.20);
    const double H       = std::clamp(QueryModularScalar(Def, "CabinetHeight", 1.64), 1.20, 2.10);
    const int    Drawers = std::clamp(QueryModularInteger(Def, "DrawerCount", 4), 2, 6);

    InitializePropDocument(Doc, Def, "SolidArc B-rep rolling pit diagnostic telemetry cabinet with display screen & drawers");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string RedMat    = ModularColourMatcapName("CabinetRedColour");
    const std::string ScreenMat = ModularColourMatcapName("TelemetryScreenColour");
    const std::string ChromeMat = ModularColourMatcapName("ChromeTrimColour");
    const std::string RubberMat = ModularColourMatcapName("CastorRubberColour");

    (void)Rec.Box({ 0.0, 0.0, 0.08 + 0.5 * H }, { W, D, H }, 0.020, "DiagnosticChassis", RedMat);
    (void)Rec.Box({ 0.0, -0.5 * D - 0.010, 0.08 + H * 0.76 }, { W * 0.82, 0.036, H * 0.34 }, 0.008, "TelemetryScreen", ScreenMat);

    const double DrawerSpan = H * 0.50;
    for (int Dr = 0; Dr < Drawers; ++Dr)
    {
        const double Dz = 0.22 + (static_cast<double>(Dr) / static_cast<double>(std::max(1, Drawers - 1))) * DrawerSpan;
        (void)Rec.Box({ 0.0, -0.5 * D - 0.016, Dz }, { W * 0.82, 0.032, 0.032 }, 0.005,
                      "DiagnosticDrawerPull_" + std::to_string(Dr + 1), ChromeMat);
    }

    int CIdx = 1;
    for (const double Sx : { -1.0, 1.0 })
    {
        for (const double Sy : { -1.0, 1.0 })
        {
            (void)Rec.Cylinder({ Sx * 0.40 * W, Sy * 0.38 * D, 0.0 }, { Sx * 0.40 * W, Sy * 0.38 * D, 0.085 }, 0.045,
                               "DiagnosticCaster_" + std::to_string(CIdx++), RubberMat);
        }
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                 12. SAFETY CABLE RAMP
//------------------------------------------------------------------------------------------------------------------------

bool BuildSafetyCableRamp(
    const ModularComponentDefinition& Def,
    SketcherDocument&                 Doc,
    std::string&                      Diag)
{
    const double RLen   = std::clamp(QueryModularScalar(Def, "RampLength", 3.60), 1.00, 8.00);
    const double RWid   = std::clamp(QueryModularScalar(Def, "RampWidth", 0.52), 0.30, 0.90);
    const double RHgt   = std::clamp(QueryModularScalar(Def, "RampHeight", 0.068), 0.035, 0.14);
    const bool   HoseOn = QueryModularToggle(Def, "AirHoseEnabled", true);

    InitializePropDocument(Doc, Def, "SolidArc B-rep heavy-duty pit floor cable protector ramp with hinged yellow lid & air hose");
    PropSolidRecorder Rec { Doc, Diag };

    const std::string RubberMat = ModularColourMatcapName("RubberBaseColour");
    const std::string YellowMat = ModularColourMatcapName("SafetyYellowColour");
    const std::string BlueMat   = ModularColourMatcapName("AirHoseBlueColour");

    // Beveled trapezoidal rubber ramp profile extruded along X (length = RLen)
    const double HalfW = 0.5 * RWid;
    const double TopW  = 0.55 * HalfW;
    const std::vector<Vector2> RampProfile = {
        { -HalfW, 0.0 },
        { +HalfW, 0.0 },
        { +TopW,  RHgt * 0.85 },
        { -TopW,  RHgt * 0.85 },
    };
    (void)Rec.Polygon(ConstructPlaneYZ({ -0.5 * RLen, 0.0, 0.0 }), RampProfile, RLen, "CableRampRubberBody", RubberMat);

    // Safety-yellow hinged channel lid recessed cleanly on top of ramp
    (void)Rec.Box({ 0.0, 0.0, RHgt * 0.92 }, { RLen * 0.96, 1.75 * TopW, RHgt * 0.24 }, 0.006, "CableRampYellowLid", YellowMat);

    if (HoseOn)
    {
        (void)Rec.CoiledCable({ 0.5 * RLen + 0.55, 0.15, 0.018 }, 0.32, 0.016, "PneumaticAirHoseCoil", BlueMat);
        (void)Rec.Cylinder({ 0.5 * RLen + 0.25, 0.15, 0.016 }, { -0.5 * RLen - 0.45, -0.42, 0.016 }, 0.014,
                           "PneumaticAirHoseRun", BlueMat);
    }

    FinalizePropDocument(Doc);
    return Rec.HealthyCondition && Doc.Summary.PresentCondition && Doc.Summary.SoundCondition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    DESCRIPTOR TABLE
//------------------------------------------------------------------------------------------------------------------------

constexpr std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)> PropDescriptors = {{
    { SolidArcPropOrdinal::TetheringWorkstation, "TetheringWorkstation", "TetheringWorkstation.solidarc", "StudioProp",
      "Hairpin studio desk, angled calibration laptop, Pelican flight cases & coiled cable", -2.42, 0.36 },
    { SolidArcPropOrdinal::FlightCaseCluster,    "FlightCaseCluster",    "FlightCaseCluster.solidarc",    "StudioProp",
      "Ribbed Pelican hard case, upright rolling gear trunk, chrome handle & coiled cable", 0.72, 0.40 },
    { SolidArcPropOrdinal::StudioWindFan,        "StudioWindFan",        "StudioWindFan.solidarc",        "StudioProp",
      "Pedestal cinema wind blower, trunnion yoke, shrouded drum, 5 blades & safety grille", -2.52, 0.28 },
    { SolidArcPropOrdinal::StudioCutterFlag,     "StudioCutterFlag",     "StudioCutterFlag.solidarc",     "StudioProp",
      "Black Duvetyne studio cutter flag in chrome perimeter frame on 3-leg C-stand", 0.78, 0.28 },
    { SolidArcPropOrdinal::HydraulicCarLift,     "HydraulicCarLift",     "HydraulicCarLift.solidarc",     "GarageProp",
      "4-post hydraulic car lift, chrome rams, safety-yellow runways, ramps & pump pack", 0.68, 0.34 },
    { SolidArcPropOrdinal::RollingToolChest,     "RollingToolChest",     "RollingToolChest.solidarc",     "GarageProp",
      "Double-bank 10-drawer cherry-red rolling tool chest, top chest, sockets & impact gun", -2.46, 0.32 },
    { SolidArcPropOrdinal::ServiceToolCart,      "ServiceToolCart",      "ServiceToolCart.solidarc",      "GarageProp",
      "2-shelf chrome service trolley, top red toolboxes, stacked racing slicks & oil jug", 0.66, 0.36 },
    { SolidArcPropOrdinal::MechanicsWorkbench,   "MechanicsWorkbench",   "MechanicsWorkbench.solidarc",   "GarageProp",
      "Butcher-block workbench, pegboard, overhead LED lamp, bench vise, tools & oil drum", -2.44, 0.30 },
    { SolidArcPropOrdinal::AirCompressorRig,     "AirCompressorRig",     "AirCompressorRig.solidarc",     "GarageProp",
      "80-gallon vertical tank air compressor, motor head, coiled hose & twin welding cart", 0.64, 0.32 },
    { SolidArcPropOrdinal::RacingTireRack,       "RacingTireRack",       "RacingTireRack.solidarc",       "GarageProp",
      "2-tier steel slick tire rack (10 slicks), low-profile floor jack & pyramid jack stands", 0.58, 0.34 },
    { SolidArcPropOrdinal::DiagnosticCabinet,    "DiagnosticCabinet",    "DiagnosticCabinet.solidarc",    "GarageProp",
      "Rolling motorsport telemetry diagnostic cabinet with backlit screen & 4 drawers", -2.44, 0.30 },
    { SolidArcPropOrdinal::SafetyCableRamp,      "SafetyCableRamp",      "SafetyCableRamp.solidarc",      "GarageProp",
      "Heavy-duty vulcanized rubber floor cable ramp with safety-yellow lid & air hose", 0.72, 0.42 },
}};

[[nodiscard]] bool BuildPropByOrdinal(
    SolidArcPropOrdinal               Ordinal,
    const ModularComponentDefinition& Def,
    SketcherDocument&                 OutDocument,
    std::string&                      OutDiagnostic)
{
    switch (Ordinal)
    {
    case SolidArcPropOrdinal::TetheringWorkstation: return BuildTetheringWorkstation(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::FlightCaseCluster:    return BuildFlightCaseCluster(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::StudioWindFan:        return BuildStudioWindFan(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::StudioCutterFlag:     return BuildStudioCutterFlag(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::HydraulicCarLift:     return BuildHydraulicCarLift(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::RollingToolChest:     return BuildRollingToolChest(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::ServiceToolCart:      return BuildServiceToolCart(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::MechanicsWorkbench:   return BuildMechanicsWorkbench(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::AirCompressorRig:     return BuildAirCompressorRig(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::RacingTireRack:       return BuildRacingTireRack(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::DiagnosticCabinet:    return BuildDiagnosticCabinet(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::SafetyCableRamp:      return BuildSafetyCableRamp(Def, OutDocument, OutDiagnostic);
    case SolidArcPropOrdinal::Count:                break;
    }
    OutDiagnostic = "unknown SolidArcPropOrdinal";
    return false;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                   PUBLIC FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

const std::array<SolidArcPropDescriptor, static_cast<std::size_t>(SolidArcPropOrdinal::Count)>&
QuerySolidArcPropDescriptors() noexcept
{
    return PropDescriptors;
}

const SolidArcPropDescriptor& RetrieveSolidArcPropDescriptor(SolidArcPropOrdinal Ordinal) noexcept
{
    const std::size_t Idx = std::min<std::size_t>(
        static_cast<std::size_t>(Ordinal),
        static_cast<std::size_t>(SolidArcPropOrdinal::Count) - 1u);
    return PropDescriptors[Idx];
}

ModularComponentDefinition ConstructDefaultSolidArcPropDefinition(SolidArcPropOrdinal Ordinal)
{
    const SolidArcPropDescriptor& Desc = RetrieveSolidArcPropDescriptor(Ordinal);
    ModularComponentDefinition Def {};
    Def.ActiveCondition     = true;
    Def.ComponentIdentifier = std::string(Desc.Identifier);
    Def.DisplayTitle        = std::string(Desc.Identifier);
    Def.CategoryLabel       = std::string(Desc.CategoryLabel);

    switch (Ordinal)
    {
    case SolidArcPropOrdinal::TetheringWorkstation:
        Def.Controls = {
            { "DeskWidth",           "Desk Width",           "Desk",    "m", ModularControlKind::Scalar, 1.48, false, 0.90, 2.40, 0.05 },
            { "DeskDepth",           "Desk Depth",           "Desk",    "m", ModularControlKind::Scalar, 0.72, false, 0.50, 1.20, 0.02 },
            { "DeskHeight",          "Desk Height",          "Desk",    "m", ModularControlKind::Scalar, 0.78, false, 0.62, 1.05, 0.02 },
            { "FlightCasesEnabled",  "Include Flight Cases", "Options", "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "CoiledCablesEnabled", "Include Coiled Cable", "Options", "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "DeskMetalColour",      "Desk Frame & Laptop", { 0.16, 0.18, 0.21 }, 0.30, 0.85, SketcherSurfaceFinish::Metal,   {}, { "DeskTopSlab", "HairpinLeg", "LaptopBase", "LaptopLid", "FlightCaseRib_" } },
            { "CasePolymerColour",    "Pelican Polymer",     { 0.19, 0.21, 0.24 }, 0.55, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "DeskDriveCase", "FlightCaseMain", "FlightCaseUpright" } },
            { "TetherScreenColour",   "Tether Display",      { 0.18, 0.42, 0.68 }, 0.10, 0.0,  SketcherSurfaceFinish::Paint,   {}, { "LaptopTetherScreen" } },
            { "ChromeHardwareColour", "Chrome Handles",      { 0.86, 0.88, 0.90 }, 0.08, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "FlightCaseHandle" } },
            { "CableRubberColour",    "Floor Cable Rubber",  { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "CoiledPowerCable", "FloorCableLead" } },
        };
        break;

    case SolidArcPropOrdinal::FlightCaseCluster:
        Def.Controls = {
            { "CaseWidth",          "Case Width",           "Dimensions", "m", ModularControlKind::Scalar, 0.68, false, 0.40, 1.10, 0.02 },
            { "CaseDepth",          "Case Depth",           "Dimensions", "m", ModularControlKind::Scalar, 0.48, false, 0.30, 0.80, 0.02 },
            { "CaseHeight",         "Case Height",          "Dimensions", "m", ModularControlKind::Scalar, 0.36, false, 0.20, 0.60, 0.02 },
            { "UprightCaseEnabled", "Include Upright Trunk","Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "CoiledCableEnabled", "Include Coiled Cable", "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "CasePolymerColour",    "Pelican Case Shell",  { 0.19, 0.21, 0.24 }, 0.52, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "PelicanMainCase", "UprightEquipmentCase" } },
            { "LatchTrimColour",      "Ribs & Latches",      { 0.12, 0.13, 0.15 }, 0.35, 0.70, SketcherSurfaceFinish::Metal,   {}, { "CaseLidRib_", "CaseLatch" } },
            { "ChromeHardwareColour", "Chrome Pull Handle",  { 0.86, 0.88, 0.90 }, 0.08, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "UprightPullHandle", "UprightHandlePost" } },
            { "CableRubberColour",    "Power Cable Rubber",  { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "CoiledStageCable", "StageCableTail" } },
        };
        break;

    case SolidArcPropOrdinal::StudioWindFan:
        Def.Controls = {
            { "StandHeight",        "Hub Height",           "Dimensions", "m", ModularControlKind::Scalar, 1.28, false, 0.90, 1.85, 0.04 },
            { "FanRadius",          "Drum Radius",          "Dimensions", "m", ModularControlKind::Scalar, 0.52, false, 0.32, 0.72, 0.02 },
            { "GuardGrilleEnabled", "Include Safety Grille","Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "PowerCableEnabled",  "Include Power Cable",  "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "FanHousingColour",  "Drum Shroud & Yoke", { 0.26, 0.28, 0.32 }, 0.34, 0.75, SketcherSurfaceFinish::Metal,   {}, { "FanDrumShroud", "Yoke" } },
            { "FanBladeColour",    "Impeller Blades",    { 0.74, 0.76, 0.80 }, 0.22, 0.90, SketcherSurfaceFinish::Brushed, {}, { "FanBlade_" } },
            { "ChromeStandColour", "Riser & Grille",     { 0.86, 0.88, 0.90 }, 0.08, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "ChromeRiserPost", "FanSpinnerHub", "GuardRing", "GuardStrut" } },
            { "MotorDarkColour",   "Motor & Base",       { 0.15, 0.16, 0.19 }, 0.38, 0.80, SketcherSurfaceFinish::Metal,   {}, { "PedestalHub", "PedestalLeg_", "RiserLockCollar", "FanDriveMotor", "MotorJunctionBox" } },
            { "RubberFootColour",  "Feet & Cable",       { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "PedestalFoot_", "FanPowerCable" } },
        };
        break;

    case SolidArcPropOrdinal::StudioCutterFlag:
        Def.Controls = {
            { "FlagWidth",   "Flag Width",   "Dimensions", "m", ModularControlKind::Scalar, 1.55, false, 0.60, 2.60, 0.05 },
            { "FlagHeight",  "Flag Height",  "Dimensions", "m", ModularControlKind::Scalar, 1.85, false, 0.60, 2.80, 0.05 },
            { "StandHeight", "Stand Height", "Dimensions", "m", ModularControlKind::Scalar, 2.65, false, 1.40, 3.80, 0.05 },
        };
        Def.ColourChannels = {
            { "FlagFabricColour", "Duvetyne Black Cloth", { 0.06, 0.06, 0.07 }, 0.92, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "FlagDuvetynePanel" } },
            { "FrameChromeColour","Chrome Frame & Riser", { 0.86, 0.88, 0.90 }, 0.08, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "FlagTopRail", "FlagBottomRail", "FlagSideRail", "CStandRiser" } },
            { "StandBaseColour",  "C-Stand Legs",         { 0.18, 0.19, 0.22 }, 0.35, 0.85, SketcherSurfaceFinish::Metal,   {}, { "CStandLeg_", "GripHeadKnuckle" } },
        };
        break;

    case SolidArcPropOrdinal::HydraulicCarLift:
        Def.Controls = {
            { "LiftHeight",           "Deck Lift Height",       "Dimensions", "m", ModularControlKind::Scalar, 2.12, false, 0.35, 2.75, 0.05 },
            { "PostHeight",           "Column Height",          "Dimensions", "m", ModularControlKind::Scalar, 3.85, false, 3.10, 4.80, 0.05 },
            { "DeckLength",           "Runway Length",          "Dimensions", "m", ModularControlKind::Scalar, 4.75, false, 3.80, 5.80, 0.10 },
            { "DeckWidth",            "Lift Width",             "Dimensions", "m", ModularControlKind::Scalar, 2.48, false, 2.10, 3.10, 0.05 },
            { "ApproachRampsEnabled", "Include Approach Ramps", "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "BridgeJackEnabled",    "Include Bridge Jack",    "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "PostSteelColour",       "Columns & Runways",  { 0.24, 0.26, 0.30 }, 0.32, 0.80, SketcherSurfaceFinish::Metal, {}, { "LiftColumn_", "TopCrossbeam", "LiftRunway_" } },
            { "SafetyYellowColour",    "Safety Carriages",   { 0.90, 0.68, 0.08 }, 0.26, 0.15, SketcherSurfaceFinish::Paint, {}, { "HazardStrip", "PostBasePlate_", "LockCarriage_", "LiftCrossbeam", "RunwayCurb_", "ApproachRamp_" } },
            { "PumpRedColour",         "Hydraulic Pump",     { 0.72, 0.08, 0.08 }, 0.22, 0.15, SketcherSurfaceFinish::Paint, {}, { "HydraulicPumpBox", "WheelChock_", "RollingBridgeJack" } },
            { "HydraulicChromeColour", "Hydraulic Rams",     { 0.88, 0.90, 0.92 }, 0.06, 1.0,  SketcherSurfaceFinish::Metal, {}, { "HydraulicRam_" } },
            { "BasePadDarkColour",     "Base Pad & Motor",   { 0.14, 0.15, 0.18 }, 0.42, 0.75, SketcherSurfaceFinish::Metal, {}, { "LiftFloorPad", "HydraulicMotor" } },
        };
        break;

    case SolidArcPropOrdinal::RollingToolChest:
        Def.Controls = {
            { "ChestWidth",        "Cabinet Width",       "Dimensions", "m", ModularControlKind::Scalar, 1.86, false, 1.10, 2.60, 0.05 },
            { "ChestDepth",        "Cabinet Depth",       "Dimensions", "m", ModularControlKind::Scalar, 0.68, false, 0.45, 1.00, 0.02 },
            { "BaseHeight",        "Base Height",         "Dimensions", "m", ModularControlKind::Scalar, 0.96, false, 0.72, 1.25, 0.02 },
            { "TopChestEnabled",   "Include Top Chest",   "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "ToolsOnTopEnabled", "Include Socket Tools","Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "CabinetRedColour", "Cherry-Red Enamel", { 0.74, 0.08, 0.08 }, 0.18, 0.15, SketcherSurfaceFinish::Paint,   {}, { "CabinetMainBody", "TopChest", "ImpactWrenchBody" } },
            { "ChromeTrimColour", "Chrome Trim",       { 0.88, 0.90, 0.92 }, 0.08, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "CasterFork_", "SidePushBar", "PushBarStandoff", "DrawerPull_", "TopDrawerPull_", "ChromeSocket_", "ImpactWrenchAnvil" } },
            { "RubberMatColour",  "Rubber Mat & Wheels",{ 0.09, 0.09, 0.10 }, 0.78, 0.0, SketcherSurfaceFinish::Plastic, {}, { "CabinetTopMat", "CasterWheel_" } },
            { "DarkSteelColour",  "Socket Tray",       { 0.16, 0.18, 0.20 }, 0.36, 0.80, SketcherSurfaceFinish::Metal,   {}, { "SocketTray" } },
        };
        break;

    case SolidArcPropOrdinal::ServiceToolCart:
        Def.Controls = {
            { "CartWidth",          "Cart Width",          "Dimensions", "m", ModularControlKind::Scalar, 1.55, false, 0.90, 2.20, 0.05 },
            { "CartDepth",          "Cart Depth",          "Dimensions", "m", ModularControlKind::Scalar, 0.72, false, 0.48, 1.10, 0.02 },
            { "CartHeight",         "Cart Height",         "Dimensions", "m", ModularControlKind::Scalar, 0.94, false, 0.72, 1.25, 0.02 },
            { "SpareSlicksEnabled", "Include Spare Slicks","Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "OilJugEnabled",      "Include Pit Oil Jug", "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "CartChromeColour",  "Stainless Frame", { 0.84, 0.86, 0.89 }, 0.14, 0.95, SketcherSurfaceFinish::Brushed, {}, { "CartLowerDeck", "CartUpperDeck", "CartUpright_", "CartPushHandle", "CartChestPull_", "CartMiniPull" } },
            { "ToolboxRedColour",  "Red Toolboxes",   { 0.74, 0.08, 0.08 }, 0.20, 0.15, SketcherSurfaceFinish::Paint,   {}, { "CartTopChest", "CartMiniToolbox", "OilJugCap" } },
            { "TyreRubberColour",  "Slick Rubber",    { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "CartCaster_", "CartSpareTyre_" } },
            { "RimAlloyColour",    "Forged Alloy Rim",{ 0.76, 0.78, 0.82 }, 0.16, 0.95, SketcherSurfaceFinish::Metal,   {}, { "CartSpareRim_" } },
            { "OilJugSilverColour","Pit Oil Jug",     { 0.80, 0.82, 0.84 }, 0.32, 0.10, SketcherSurfaceFinish::Plastic, {}, { "OilJugBody" } },
        };
        break;

    case SolidArcPropOrdinal::MechanicsWorkbench:
        Def.Controls = {
            { "BenchWidth",      "Bench Width",        "Dimensions", "m", ModularControlKind::Scalar, 2.25, false, 1.40, 3.20, 0.05 },
            { "BenchDepth",      "Bench Depth",        "Dimensions", "m", ModularControlKind::Scalar, 0.82, false, 0.55, 1.20, 0.02 },
            { "BenchHeight",     "Bench Height",       "Dimensions", "m", ModularControlKind::Scalar, 0.94, false, 0.78, 1.15, 0.02 },
            { "PegboardEnabled", "Include Pegboard",   "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "BenchViseEnabled","Include Bench Vise", "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "OilDrumEnabled",  "Include Oil Drum",   "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "TimberTopColour",   "Butcher-Block Oak", { 0.62, 0.44, 0.26 }, 0.54, 0.0,  SketcherSurfaceFinish::Paint,   {}, { "WorkbenchTimberTop" } },
            { "FrameSteelColour",  "Dark Steel Frame",  { 0.16, 0.18, 0.21 }, 0.34, 0.85, SketcherSurfaceFinish::Metal,   {}, { "WorkbenchLeg_", "PegboardPost", "TaskLampCanopy" } },
            { "PegboardGreyColour","Steel Pegboard",    { 0.28, 0.30, 0.34 }, 0.38, 0.75, SketcherSurfaceFinish::Metal,   {}, { "WorkbenchLowerShelf", "PegboardBackPanel" } },
            { "ToolRedColour",     "Vise, Box & Drum",  { 0.74, 0.08, 0.08 }, 0.22, 0.15, SketcherSurfaceFinish::Paint,   {}, { "ScrewdriverHandle_", "BenchViseBody", "BenchToolbox", "OilDrumBody" } },
            { "SafetyYellowColour","Oil Drum Stripes",  { 0.90, 0.68, 0.08 }, 0.28, 0.15, SketcherSurfaceFinish::Paint,   {}, { "OilDrumBand" } },
            { "ChromeToolColour",  "Chrome Tools",      { 0.86, 0.88, 0.90 }, 0.10, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "PegWrench_", "ScrewdriverShaft_", "BenchViseHandle", "BenchToolboxHandle" } },
            { "TaskLampLedColour", "Overhead LED Strip",{ 0.96, 0.97, 0.99 }, 0.08, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "TaskLampLedDiffuser" } },
        };
        break;

    case SolidArcPropOrdinal::AirCompressorRig:
        Def.Controls = {
            { "TankHeight",         "Tank Cylinder Height",  "Dimensions", "m", ModularControlKind::Scalar, 1.48, false, 1.05, 1.90, 0.04 },
            { "TankRadius",         "Tank Radius",           "Dimensions", "m", ModularControlKind::Scalar, 0.28, false, 0.20, 0.38, 0.01 },
            { "WeldingCartEnabled", "Include Welding Cart",  "Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
            { "CoiledHoseEnabled",  "Include Pneumatic Hose","Options",    "",  ModularControlKind::Toggle, 0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "TankRedColour",      "Compressor Tank Red", { 0.74, 0.08, 0.08 }, 0.20, 0.15, SketcherSurfaceFinish::Paint, {}, { "CompressorTank" } },
            { "GasBlueColour",      "Oxygen Cylinder Blue",{ 0.14, 0.38, 0.72 }, 0.24, 0.15, SketcherSurfaceFinish::Paint, {}, { "OxygenBottle" } },
            { "SafetyYellowColour", "Acetylene & Hose",    { 0.90, 0.68, 0.08 }, 0.28, 0.10, SketcherSurfaceFinish::Paint, {}, { "AcetyleneBottle", "AirHoseCoil_" } },
            { "FrameDarkColour",    "Skid & Cart Frame",   { 0.15, 0.16, 0.19 }, 0.36, 0.85, SketcherSurfaceFinish::Metal, {}, { "CompressorSkidBase", "CompressorMotorPlate", "CompressorPumpHead", "Welding" } },
            { "PumpGreyColour",     "Motor Housing",       { 0.28, 0.30, 0.34 }, 0.34, 0.80, SketcherSurfaceFinish::Metal, {}, { "CompressorMotor" } },
            { "ValveChromeColour",  "Valves & Gauge",      { 0.86, 0.88, 0.90 }, 0.10, 1.0,  SketcherSurfaceFinish::Metal, {}, { "PressureGauge", "OxygenBottleValve", "AcetyleneBottleValve" } },
        };
        break;

    case SolidArcPropOrdinal::RacingTireRack:
        Def.Controls = {
            { "RackWidth",         "Rack Width",           "Dimensions", "m", ModularControlKind::Scalar,  2.40, false, 1.40, 3.40, 0.10 },
            { "RackHeight",        "Rack Height",          "Dimensions", "m", ModularControlKind::Scalar,  1.95, false, 1.40, 2.60, 0.05 },
            { "TiresPerTier",      "Tires Per Tier",       "Dimensions", "",  ModularControlKind::Integer, 5.0,  false, 2.0,  7.0,  1.0 },
            { "FloorJackEnabled",  "Include Trolley Jack", "Options",    "",  ModularControlKind::Toggle,  0.0,  true,  0.0,  1.0,  1.0 },
            { "JackStandsEnabled", "Include Jack Stands",  "Options",    "",  ModularControlKind::Toggle,  0.0,  true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "RackSteelColour",    "Rack Uprights",    { 0.22, 0.24, 0.28 }, 0.34, 0.80, SketcherSurfaceFinish::Metal,   {}, { "RackUpright_", "JackStandSaddle_" } },
            { "SafetyYellowColour", "Beams & Stands",   { 0.90, 0.68, 0.08 }, 0.26, 0.15, SketcherSurfaceFinish::Paint,   {}, { "RackBeam", "JackStandBase_" } },
            { "TyreRubberColour",   "Slick Rubber",     { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "RacingSlick_" } },
            { "RimAlloyColour",     "Racing Alloy Rim", { 0.76, 0.78, 0.82 }, 0.16, 0.95, SketcherSurfaceFinish::Metal,   {}, { "RacingRim_" } },
            { "FloorJackRedColour", "Floor Jack Body",  { 0.74, 0.08, 0.08 }, 0.20, 0.15, SketcherSurfaceFinish::Paint,   {}, { "FloorTrolleyJack" } },
            { "ChromeHandleColour", "Pump Handle",      { 0.86, 0.88, 0.90 }, 0.10, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "FloorJackHandle" } },
        };
        break;

    case SolidArcPropOrdinal::DiagnosticCabinet:
        Def.Controls = {
            { "CabinetWidth",  "Cabinet Width",  "Dimensions", "m", ModularControlKind::Scalar,  1.16, false, 0.70, 1.80, 0.04 },
            { "CabinetDepth",  "Cabinet Depth",  "Dimensions", "m", ModularControlKind::Scalar,  0.84, false, 0.50, 1.20, 0.02 },
            { "CabinetHeight", "Cabinet Height", "Dimensions", "m", ModularControlKind::Scalar,  1.64, false, 1.20, 2.10, 0.04 },
            { "DrawerCount",   "Drawer Count",   "Dimensions", "",  ModularControlKind::Integer, 4.0,  false, 2.0,  6.0,  1.0 },
        };
        Def.ColourChannels = {
            { "CabinetRedColour",      "Pit Cabinet Red",   { 0.74, 0.08, 0.08 }, 0.20, 0.15, SketcherSurfaceFinish::Paint,   {}, { "DiagnosticChassis" } },
            { "TelemetryScreenColour", "Telemetry Monitor", { 0.18, 0.42, 0.68 }, 0.10, 0.0,  SketcherSurfaceFinish::Paint,   {}, { "TelemetryScreen" } },
            { "ChromeTrimColour",      "Drawer Pulls",      { 0.86, 0.88, 0.90 }, 0.10, 1.0,  SketcherSurfaceFinish::Metal,   {}, { "DiagnosticDrawerPull_" } },
            { "CastorRubberColour",    "Swivel Castors",    { 0.09, 0.09, 0.10 }, 0.78, 0.0,  SketcherSurfaceFinish::Plastic, {}, { "DiagnosticCaster_" } },
        };
        break;

    case SolidArcPropOrdinal::SafetyCableRamp:
        Def.Controls = {
            { "RampLength",     "Ramp Length",          "Dimensions", "m", ModularControlKind::Scalar, 3.60,  false, 1.00, 8.00, 0.20 },
            { "RampWidth",      "Ramp Width",           "Dimensions", "m", ModularControlKind::Scalar, 0.52,  false, 0.30, 0.90, 0.02 },
            { "RampHeight",     "Ramp Height",          "Dimensions", "m", ModularControlKind::Scalar, 0.068, false, 0.035, 0.14, 0.005 },
            { "AirHoseEnabled", "Include Pneumatic Hose","Options",   "",  ModularControlKind::Toggle, 0.0,   true,  0.0,  1.0,  1.0 },
        };
        Def.ColourChannels = {
            { "RubberBaseColour",  "Vulcanized Ramp Base", { 0.10, 0.10, 0.11 }, 0.76, 0.0, SketcherSurfaceFinish::Plastic, {}, { "CableRampRubberBody" } },
            { "SafetyYellowColour","Hinged Safety Lid",    { 0.90, 0.68, 0.08 }, 0.26, 0.1, SketcherSurfaceFinish::Paint,   {}, { "CableRampYellowLid" } },
            { "AirHoseBlueColour", "Pneumatic Air Hose",   { 0.14, 0.42, 0.76 }, 0.35, 0.0, SketcherSurfaceFinish::Plastic, {}, { "PneumaticAirHose" } },
        };
        break;

    case SolidArcPropOrdinal::Count:
        break;
    }

    return Def;
}

SketcherDocument ConstructSolidArcPropDocument(SolidArcPropOrdinal Ordinal, std::string& OutFailureDiagnostic)
{
    OutFailureDiagnostic.clear();
    const ModularComponentDefinition Def = ConstructDefaultSolidArcPropDefinition(Ordinal);
    SketcherDocument Doc {};
    (void)BuildPropByOrdinal(Ordinal, Def, Doc, OutFailureDiagnostic);
    return Doc;
}

void RegisterSolidArcPropModularBuilders()
{
    for (const SolidArcPropDescriptor& Desc : PropDescriptors)
    {
        const SolidArcPropOrdinal Ord = Desc.Ordinal;
        RegisterModularComponentBuilder(
            { std::string(Desc.Identifier), std::string(Desc.Identifier), std::string(Desc.CategoryLabel) },
            [Ord]() { return ConstructDefaultSolidArcPropDefinition(Ord); },
            [Ord](const ModularComponentDefinition& Def, SketcherDocument& OutDoc, std::string& OutDiag)
            {
                return BuildPropByOrdinal(Ord, Def, OutDoc, OutDiag);
            });
    }
}

} // namespace Frontier::Workspaces::Sketcher
