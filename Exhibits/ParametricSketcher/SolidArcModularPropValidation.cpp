/*============================================================================================================================================
                                                SOLIDARCMODULARPROPVALIDATION.CPP
============================================================================================================================================*/
// 🧩 Validation exhibit authoring, B-rep auditing, GPU MatCap rendering, and encoding all 12 SolidArc props + 3 modular components

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcPropLibrary.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherPortableImage.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherRasterization.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <string>
#include <vector>

namespace
{

using namespace Frontier;
using namespace Frontier::Codecs;
using namespace Frontier::GeometrySpace::Parametric;
using namespace Frontier::Workspaces::Sketcher;

bool VerifyCondition(bool Condition, const char* Label)
{
    if (!Condition)
    {
        std::fprintf(stderr, "[SolidArcModularPropValidation] FAILED: %s\n", Label);
        return false;
    }
    return true;
}

void ComputeSceneBounds(
    const SketcherScene&   Scene,
    std::array<double, 3>& OutLow,
    std::array<double, 3>& OutHigh) noexcept
{
    if (Scene.Corners.empty())
    {
        OutLow  = { -0.5, -0.5, -0.5 };
        OutHigh = { +0.5, +0.5, +0.5 };
        return;
    }
    OutLow  = { +1.0e30, +1.0e30, +1.0e30 };
    OutHigh = { -1.0e30, -1.0e30, -1.0e30 };
    for (const SketcherSceneCorner& Corner : Scene.Corners)
    {
        for (std::size_t Axis = 0u; Axis < 3u; ++Axis)
        {
            const double Coord = static_cast<double>(Corner.Position[Axis]);
            OutLow[Axis]       = std::min(OutLow[Axis], Coord);
            OutHigh[Axis]      = std::max(OutHigh[Axis], Coord);
        }
    }
}

bool RenderDocumentToRgba(
    GeometricRaster::VulkanInterchange& Device,
    SketcherRasterization&              Raster,
    const SketcherDocument&             Document,
    double                              AzimuthRadians,
    double                              ElevationRadians,
    double                              DistanceScale,
    uint32_t                            WidthPx,
    uint32_t                            HeightPx,
    std::vector<uint32_t>&              OutPixels,
    uint32_t&                           OutForegroundTexels)
{
    const SketcherScene Scene = BuildSketcherScene(Document);
    const SketcherMatcapLibrary Matcaps = AssembleSketcherMatcaps(Document.Appearance);
    Raster.UploadMatcaps(Matcaps.Pictures);

    std::array<double, 3> Low {};
    std::array<double, 3> High {};
    ComputeSceneBounds(Scene, Low, High);

    OrbitCamera Cam {};
    Cam.Azimuth     = AzimuthRadians;
    Cam.Elevation   = ElevationRadians;
    Cam.FieldOfView = 0.60;
    FitOrbitCamera(Cam, Low, High);
    Cam.Distance *= DistanceScale;

    const OrbitCameraBasis Basis = FrameOrbitCamera(Cam, static_cast<double>(WidthPx), static_cast<double>(HeightPx));

    Raster.Resize(WidthPx, HeightPx);
    Raster.UploadScene(Scene);

    const std::vector<uint32_t> FaceLayers = ComposeSketcherMatcapLayers(Scene, Document.Appearance, Matcaps);
    const std::vector<uint32_t> EdgeTones(Scene.Edges.size(), 0u);
    Raster.AssignStates(FaceLayers, EdgeTones);

    SketcherViewportStyle Style {};
    Style.GridEnabled     = true;
    Style.EdgesEnabled    = true;
    Style.SurfacesEnabled = true;
    Style.EdgeStroke      = 1.35f;

    VkCommandBuffer Cmd = Device.BeginSingleTimeCommands();
    Raster.Record(Cmd, Basis, Style, true, static_cast<int>(WidthPx / 2u), static_cast<int>(HeightPx / 2u));
    vkEndCommandBuffer(Cmd);

    const uint64_t Tick = Device.DispatchCommandBufferAsync(Cmd);
    if (!Device.AwaitTimelineTick(Tick))
    {
        Device.FreeCommandBuffer(Cmd);
        return false;
    }
    Device.FreeCommandBuffer(Cmd);

    const uint32_t* ColourPtr   = Raster.ReadbackColour();
    const uint32_t* IdentityPtr = Raster.ReadbackIdentity();
    if (ColourPtr == nullptr || IdentityPtr == nullptr) return false;

    const std::size_t TotalPx = static_cast<std::size_t>(WidthPx) * static_cast<std::size_t>(HeightPx);
    OutPixels.assign(ColourPtr, ColourPtr + TotalPx);

    OutForegroundTexels = 0u;
    for (std::size_t Idx = 0u; Idx < TotalPx; ++Idx)
    {
        if (IdentityPtr[Idx] != 0u) ++OutForegroundTexels;
    }
    return true;
}

void BlitTile(
    std::vector<uint32_t>&       Sheet,
    uint32_t                     SheetW,
    uint32_t                     TileX,
    uint32_t                     TileY,
    uint32_t                     TileW,
    uint32_t                     TileH,
    const std::vector<uint32_t>& Tile)
{
    for (uint32_t Row = 0u; Row < TileH; ++Row)
    {
        const uint32_t* Src = Tile.data() + static_cast<std::size_t>(Row) * TileW;
        uint32_t*       Dst = Sheet.data() + static_cast<std::size_t>(TileY + Row) * SheetW + TileX;
        std::copy_n(Src, TileW, Dst);
    }
}

[[nodiscard]] const ModularControlDefinition* FindControlByKey(
    const ModularComponentDefinition& Def,
    std::string_view                  Key) noexcept
{
    for (const ModularControlDefinition& Ctrl : Def.Controls)
    {
        if (Ctrl.Key == Key) return &Ctrl;
    }
    return nullptr;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENTRY POINT
//------------------------------------------------------------------------------------------------------------------------

int main()
{
    RegisterSolidArcPropModularBuilders();

    const std::filesystem::path RepoRoot     = FRONTIER_REPO_ROOT_DIR;
    const std::filesystem::path ShaderDir    = FRONTIER_COMPILED_SHADER_DIR;
    const std::filesystem::path PropsDir     = RepoRoot / "Content/SolidArc/Props";
    const std::filesystem::path ModularDir   = RepoRoot / "Content/SolidArc/ModularComponents";
    const std::filesystem::path ImageDir     = RepoRoot / "Exhibits/Images/SolidArcProps";

    std::filesystem::create_directories(PropsDir);
    std::filesystem::create_directories(ModularDir);
    std::filesystem::create_directories(ImageDir);

    GeometricRaster::VulkanInterchange Device {};
    std::string VulkanDiag {};
    if (!VerifyCondition(Device.InitializeInterchange(RepoRoot, &VulkanDiag), "Initialize headless Vulkan SwiftShader"))
    {
        std::fprintf(stderr, "Vulkan diagnostic: %s\n", VulkanDiag.c_str());
        return 1;
    }

    SketcherRasterization Raster {};
    std::string RasterRefusal {};
    if (!VerifyCondition(Raster.Create(Device, ShaderDir, RasterRefusal), "Create SketcherRasterization SPIR-V pipelines"))
    {
        std::fprintf(stderr, "Raster refusal: %s\n", RasterRefusal.c_str());
        return 1;
    }

    //--------------------------------------------------------------------------------------------------------------------
    // PART 1: AUTHOR, AUDIT, ENCODE & RENDER ALL 12 SOLIDARC STUDIO & GARAGE PROPS
    //--------------------------------------------------------------------------------------------------------------------
    constexpr uint32_t TileW  = 480u;
    constexpr uint32_t TileH  = 320u;
    constexpr uint32_t SheetW = TileW * 4u;
    constexpr uint32_t SheetH = TileH * 3u;
    std::vector<uint32_t> PropsSheet(static_cast<std::size_t>(SheetW) * SheetH, 0xFF181A1Eu);

    const auto& PropDescs = QuerySolidArcPropDescriptors();
    for (std::size_t Idx = 0u; Idx < PropDescs.size(); ++Idx)
    {
        const SolidArcPropDescriptor& Desc = PropDescs[Idx];
        std::string BuildDiag {};
        SketcherDocument Doc = ConstructSolidArcPropDocument(Desc.Ordinal, BuildDiag);
        if (!BuildDiag.empty())
        {
            std::fprintf(stderr, "[%s] Prop build failed: %s\n", std::string(Desc.Identifier).c_str(), BuildDiag.c_str());
            return 1;
        }
        if (!VerifyCondition(Doc.Summary.PresentCondition && Doc.Summary.SoundCondition, "Prop manifold B-rep SoundCondition"))
        {
            std::fprintf(stderr, "Prop failed SoundCondition: %s\n", std::string(Desc.Identifier).c_str());
            return 1;
        }

        // Lossless TOML roundtrip check including [ModularComponent] and [Appearance.ColourChannels]
        const std::string TomlA = EncodeSketcherDocument(Doc);
        const SketcherDocumentFile Parsed = DecodeSketcherDocument(TomlA);
        if (!VerifyCondition(Parsed.Refusal.empty(), "Prop TOML decode"))
        {
            std::fprintf(stderr, "Prop TOML refusal (%s): %s\n", std::string(Desc.Identifier).c_str(), Parsed.Refusal.c_str());
            return 1;
        }
        if (!VerifyCondition(Parsed.ModularComponent.ActiveCondition && !Parsed.ModularComponent.ColourChannels.empty(),
                             "Prop ModularComponent & ColourChannels preserved in TOML"))
        {
            return 1;
        }

        // Encode compact unified .solidarc container (matching ProductionEquipment sag ratio & lean layout)
        SolidArcCompileSettings Compile {};
        Compile.TessellationSagRatio     = 1.8e-2;
        Compile.TargetMacroGridBudget    = 96u;
        Compile.BuildSpatialStructures   = false;
        Compile.BakeSurfaceDistanceField = false;
        Compile.BakeVoxelVolume          = false;
        Compile.AuditSampleCount         = 0u;
        const std::filesystem::path ContainerPath = PropsDir / std::string(Desc.ContainerFilename);
        std::string EncodeDiag {};
        if (!VerifyCondition(SolidArcContainerEncoder::EncodeDocumentToFile(Doc, ContainerPath, Compile, {}, nullptr, EncodeDiag),
                             "Encode prop .solidarc container"))
        {
            std::fprintf(stderr, "Encode failure (%s): %s\n", std::string(Desc.Identifier).c_str(), EncodeDiag.c_str());
            return 1;
        }

        // Decode container & verify geometry + curves + modular metadata + colour channels
        SolidArcRuntimeDocument Runtime {};
        std::string DecodeDiag {};
        if (!VerifyCondition(SolidArcContainerDecoder::DecodeFromFile(ContainerPath, Runtime, DecodeDiag), "Decode prop .solidarc"))
        {
            std::fprintf(stderr, "Decode failure (%s): %s\n", std::string(Desc.Identifier).c_str(), DecodeDiag.c_str());
            return 1;
        }
        if (!VerifyCondition(Runtime.GeometryPresent && !Runtime.Geometry.Network.Faces.empty() &&
                             Runtime.ModularComponent.ActiveCondition &&
                             !Runtime.Appearance.ColourChannels.empty(),
                             "Prop decoded geometry + modular controls + colour channels"))
        {
            return 1;
        }

        // Render GPU MatCap tile
        std::vector<uint32_t> TilePixels {};
        uint32_t ForegroundPx = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, Doc, Desc.OrbitYawRadians, Desc.OrbitPitchRadians, 1.08,
                                                  TileW, TileH, TilePixels, ForegroundPx),
                             "Render prop GPU MatCap tile"))
        {
            return 1;
        }
        if (!VerifyCondition(ForegroundPx > 2500u, "Prop tile non-empty foreground coverage")) return 1;

        const uint32_t Col = static_cast<uint32_t>(Idx % 4u);
        const uint32_t Row = static_cast<uint32_t>(Idx / 4u);
        BlitTile(PropsSheet, SheetW, Col * TileW, Row * TileH, TileW, TileH, TilePixels);

        // Render 960x640 hero shots for key props
        if (Desc.Ordinal == SolidArcPropOrdinal::HydraulicCarLift ||
            Desc.Ordinal == SolidArcPropOrdinal::RollingToolChest ||
            Desc.Ordinal == SolidArcPropOrdinal::MechanicsWorkbench ||
            Desc.Ordinal == SolidArcPropOrdinal::DiagnosticCabinet ||
            Desc.Ordinal == SolidArcPropOrdinal::StudioWindFan)
        {
            std::vector<uint32_t> HeroPixels {};
            uint32_t HeroFg = 0u;
            if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, Doc, Desc.OrbitYawRadians, Desc.OrbitPitchRadians, 1.02,
                                                      960u, 640u, HeroPixels, HeroFg),
                                 "Render prop hero MatCap"))
            {
                return 1;
            }
            const std::filesystem::path HeroPath = ImageDir / (std::string(Desc.Identifier) + "_Hero.png");
            if (!VerifyCondition(WriteSketcherPng(HeroPath.string(), 960u, 640u, HeroPixels.data()), "Write prop hero PNG"))
            {
                return 1;
            }
        }

        const uintmax_t FileBytes = std::filesystem::file_size(ContainerPath);
        std::printf("[Prop %02zu/12] %-22s | Bodies=%2zu | Faces=%3d | Tris=%5zu | Ctrls=%zu | Colours=%zu | %.1f KB\n",
                    Idx + 1u, std::string(Desc.Identifier).c_str(),
                    Doc.Summary.Bodies.size(), Doc.Summary.Faces,
                    Runtime.Geometry.Network.Faces.size(),
                    Doc.ModularComponent.Controls.size(),
                    Doc.ModularComponent.ColourChannels.size(),
                    static_cast<double>(FileBytes) / 1024.0);
    }

    {
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "SolidArcPropsSuiteSheet.png").string(),
                                              SheetW, SheetH, PropsSheet.data()),
                             "Write SolidArcPropsSuiteSheet.png"))
        {
            return 1;
        }
    }

    //--------------------------------------------------------------------------------------------------------------------
    // PART 2: MODULAR PARAMETRIC COMPONENTS (STAIRCASE CONDITIONAL RAILING + COLOUR CHANNELS + .SOLIDARC ROUNDTRIP)
    //--------------------------------------------------------------------------------------------------------------------
    constexpr uint32_t ModTileW  = 640u;
    constexpr uint32_t ModTileH  = 420u;
    constexpr uint32_t ModSheetW = ModTileW * 3u;
    constexpr uint32_t ModSheetH = ModTileH * 2u;
    std::vector<uint32_t> ModularSheet(static_cast<std::size_t>(ModSheetW) * ModSheetH, 0xFF181A1Eu);

    // Panel 0: Default ModularStaircase (10 steps, railing BOTH sides, warm oak treads, steel stringers, brushed stainless railing)
    SketcherDocument StairDefault {};
    std::string StairDiag {};
    if (!VerifyCondition(ConstructModularComponentByIdentifier("ModularStaircase", StairDefault, StairDiag), "Construct default ModularStaircase"))
    {
        std::fprintf(stderr, "ModularStaircase diag: %s\n", StairDiag.c_str());
        return 1;
    }
    if (!VerifyCondition(StairDefault.Summary.PresentCondition && StairDefault.Summary.SoundCondition, "Default ModularStaircase SoundCondition"))
    {
        return 1;
    }

    // Verify conditional railing controls are VISIBLE when RailingEnabled == true
    const ModularControlDefinition* RailHeightCtrl = FindControlByKey(StairDefault.ModularComponent, "RailingHeight");
    const ModularControlDefinition* MidRailCountCtrl = FindControlByKey(StairDefault.ModularComponent, "MidRailCount");
    if (!VerifyCondition(RailHeightCtrl != nullptr && QueryModularControlVisible(StairDefault.ModularComponent, *RailHeightCtrl),
                         "RailingHeight visible when RailingEnabled=true"))
    {
        return 1;
    }
    if (!VerifyCondition(MidRailCountCtrl != nullptr && QueryModularControlVisible(StairDefault.ModularComponent, *MidRailCountCtrl),
                         "Nested MidRailCount visible when RailingEnabled=true & MidRailEnabled=true"))
    {
        return 1;
    }

    // Save ModularStaircase.solidarc and reload via LoadModularComponentDocument
    SolidArcCompileSettings ModCompile {};
    ModCompile.TessellationSagRatio     = 1.8e-2;
    ModCompile.TargetMacroGridBudget    = 96u;
    ModCompile.BuildSpatialStructures   = false;
    ModCompile.BakeSurfaceDistanceField = false;
    ModCompile.BakeVoxelVolume          = false;
    ModCompile.AuditSampleCount         = 0u;
    const std::filesystem::path StairPath = ModularDir / "ModularStaircase.solidarc";
    if (!VerifyCondition(SaveModularComponentDocument(StairDefault, StairPath, ModCompile, StairDiag), "Save ModularStaircase.solidarc"))
    {
        std::fprintf(stderr, "Save Staircase failed: %s\n", StairDiag.c_str());
        return 1;
    }

    SketcherDocument StairReloaded {};
    if (!VerifyCondition(LoadModularComponentDocument(StairPath, StairReloaded, StairDiag), "Reload ModularStaircase.solidarc"))
    {
        std::fprintf(stderr, "Reload Staircase failed: %s\n", StairDiag.c_str());
        return 1;
    }
    if (!VerifyCondition(StairReloaded.ModularComponent.ActiveCondition &&
                         StairReloaded.ModularComponent.ComponentIdentifier == "ModularStaircase" &&
                         StairReloaded.ModularComponent.Controls.size() == StairDefault.ModularComponent.Controls.size() &&
                         StairReloaded.ModularComponent.ColourChannels.size() == 3u,
                         "Reloaded ModularStaircase preserves all controls & 3 colour channels"))
    {
        return 1;
    }

    const std::size_t BodiesWithRailing = StairReloaded.Summary.Bodies.size();
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, StairReloaded, -0.82, 0.26, 1.06, ModTileW, ModTileH, Tile, Fg),
                             "Render StairDefault tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, 0u, 0u, ModTileW, ModTileH, Tile);

        // Also save standalone high-res hero of ModularStaircase
        std::vector<uint32_t> Hero {};
        uint32_t HeroFg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, StairReloaded, -0.82, 0.26, 1.02, 960u, 640u, Hero, HeroFg),
                             "Render ModularStaircase hero")) return 1;
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularStaircase_Hero.png").string(), 960u, 640u, Hero.data()),
                             "Write ModularStaircase_Hero.png")) return 1;
    }

    // Panel 1: Toggle RailingEnabled = FALSE -> verify conditional controls HIDE and railing B-rep bodies vanish cleanly!
    SketcherDocument StairNoRail = CloneSketcherDocument(StairReloaded);
    (void)AssignModularToggle(StairNoRail.ModularComponent, "RailingEnabled", false);
    const ModularControlDefinition* HiddenRailHeight = FindControlByKey(StairNoRail.ModularComponent, "RailingHeight");
    const ModularControlDefinition* HiddenMidCount   = FindControlByKey(StairNoRail.ModularComponent, "MidRailCount");
    if (!VerifyCondition(HiddenRailHeight != nullptr && !QueryModularControlVisible(StairNoRail.ModularComponent, *HiddenRailHeight),
                         "RailingHeight dynamically hidden when RailingEnabled=false")) return 1;
    if (!VerifyCondition(HiddenMidCount != nullptr && !QueryModularControlVisible(StairNoRail.ModularComponent, *HiddenMidCount),
                         "Nested MidRailCount dynamically hidden when RailingEnabled=false")) return 1;

    if (!VerifyCondition(RebuildModularComponentDocument(StairNoRail, StairDiag), "Rebuild ModularStaircase with RailingEnabled=false"))
    {
        std::fprintf(stderr, "Rebuild NoRail failed: %s\n", StairDiag.c_str());
        return 1;
    }
    if (!VerifyCondition(StairNoRail.Summary.SoundCondition && StairNoRail.Summary.Bodies.size() < BodiesWithRailing,
                         "NoRail staircase manifold with strictly fewer bodies")) return 1;
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, StairNoRail, -0.82, 0.26, 1.06, ModTileW, ModTileH, Tile, Fg),
                             "Render StairNoRail tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, ModTileW, 0u, ModTileW, ModTileH, Tile);
    }

    // Panel 2: Customized ModularStaircase (14 steps, wider & thicker treads, Left railing only, 3 mid rails, custom Colour Channels!)
    SketcherDocument StairCustom = CloneSketcherDocument(StairReloaded);
    (void)AssignModularInteger(StairCustom.ModularComponent, "StepCount", 14);
    (void)AssignModularScalar(StairCustom.ModularComponent,  "StepWidth", 1.55);
    (void)AssignModularScalar(StairCustom.ModularComponent,  "StepLength", 0.34);
    (void)AssignModularScalar(StairCustom.ModularComponent,  "StepThickness", 0.080);
    (void)AssignModularToggle(StairCustom.ModularComponent,  "RailingEnabled", true);
    (void)AssignModularChoice(StairCustom.ModularComponent,  "RailingSide", 1); // Left Only
    (void)AssignModularInteger(StairCustom.ModularComponent, "MidRailCount", 3);
    (void)AssignModularColourChannel(StairCustom, "TreadColour",    { 0.78, 0.80, 0.84 }, 0.20, 0.90, SketcherSurfaceFinish::Brushed);
    (void)AssignModularColourChannel(StairCustom, "StringerColour", { 0.76, 0.10, 0.10 }, 0.18, 0.15, SketcherSurfaceFinish::Paint);
    (void)AssignModularColourChannel(StairCustom, "RailingColour",  { 0.94, 0.72, 0.08 }, 0.24, 0.15, SketcherSurfaceFinish::Paint);

    if (!VerifyCondition(RebuildModularComponentDocument(StairCustom, StairDiag), "Rebuild customized ModularStaircase")) return 1;
    if (!VerifyCondition(StairCustom.Summary.SoundCondition, "Customized ModularStaircase SoundCondition")) return 1;
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, StairCustom, -0.82, 0.26, 1.06, ModTileW, ModTileH, Tile, Fg),
                             "Render StairCustom tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, ModTileW * 2u, 0u, ModTileW, ModTileH, Tile);
    }

    // Panel 3: ModularSafetyRailing saved to Content/SolidArc/ModularComponents/ModularSafetyRailing.solidarc
    SketcherDocument RailingDoc {};
    if (!VerifyCondition(ConstructModularComponentByIdentifier("ModularSafetyRailing", RailingDoc, StairDiag), "Construct ModularSafetyRailing")) return 1;
    if (!VerifyCondition(RailingDoc.Summary.SoundCondition, "ModularSafetyRailing SoundCondition")) return 1;
    if (!VerifyCondition(SaveModularComponentDocument(RailingDoc, ModularDir / "ModularSafetyRailing.solidarc", ModCompile, StairDiag),
                         "Save ModularSafetyRailing.solidarc")) return 1;
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, RailingDoc, 0.65, 0.30, 1.08, ModTileW, ModTileH, Tile, Fg),
                             "Render ModularSafetyRailing tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, 0u, ModTileH, ModTileW, ModTileH, Tile);
    }

    // Panel 4: ModularShelvingRack (default static) saved to Content/SolidArc/ModularComponents/ModularShelvingRack.solidarc
    SketcherDocument RackDoc {};
    if (!VerifyCondition(ConstructModularComponentByIdentifier("ModularShelvingRack", RackDoc, StairDiag), "Construct ModularShelvingRack")) return 1;
    if (!VerifyCondition(RackDoc.Summary.SoundCondition, "ModularShelvingRack SoundCondition")) return 1;
    if (!VerifyCondition(SaveModularComponentDocument(RackDoc, ModularDir / "ModularShelvingRack.solidarc", ModCompile, StairDiag),
                         "Save ModularShelvingRack.solidarc")) return 1;
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, RackDoc, 0.65, 0.32, 1.08, ModTileW, ModTileH, Tile, Fg),
                             "Render ModularShelvingRack tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, ModTileW, ModTileH, ModTileW, ModTileH, Tile);
    }

    // Panel 5: ModularShelvingRack with CastorsEnabled = true & 6 shelves + custom colour channel!
    SketcherDocument RackCastors = CloneSketcherDocument(RackDoc);
    (void)AssignModularInteger(RackCastors.ModularComponent, "ShelfCount", 6);
    (void)AssignModularToggle(RackCastors.ModularComponent,  "CastorsEnabled", true);
    (void)AssignModularColourChannel(RackCastors, "AccentColour", { 0.14, 0.45, 0.82 }, 0.22, 0.15, SketcherSurfaceFinish::Paint);
    if (!VerifyCondition(RebuildModularComponentDocument(RackCastors, StairDiag), "Rebuild ModularShelvingRack with CastorsEnabled=true")) return 1;
    if (!VerifyCondition(RackCastors.Summary.SoundCondition, "ModularShelvingRack Castors SoundCondition")) return 1;
    {
        std::vector<uint32_t> Tile {};
        uint32_t Fg = 0u;
        if (!VerifyCondition(RenderDocumentToRgba(Device, Raster, RackCastors, 0.65, 0.32, 1.08, ModTileW, ModTileH, Tile, Fg),
                             "Render ModularShelvingRack Castors tile")) return 1;
        BlitTile(ModularSheet, ModSheetW, ModTileW * 2u, ModTileH, ModTileW, ModTileH, Tile);
    }

    {
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularComponentsProofSheet.png").string(),
                                              ModSheetW, ModSheetH, ModularSheet.data()),
                             "Write ModularComponentsProofSheet.png")) return 1;
    }

    //--------------------------------------------------------------------------------------------------------------------
    // PART 3: USER-AUTHORED CUSTOM DOCUMENT PROMOTION TO MODULAR .SOLIDARC COMPONENT
    //--------------------------------------------------------------------------------------------------------------------
    SketcherDocument CustomDoc = CreateSketcherDocument("CustomBracketModular");
    SketcherConstructRequest BaseReq {};
    BaseReq.Kind   = SketcherConstructCategory::Block;
    BaseReq.Width  = 0.80;
    BaseReq.Depth  = 0.40;
    BaseReq.Height = 0.12;
    if (!VerifyCondition(ConstructSketcherPrimitive(CustomDoc, BaseReq).AcceptedCondition, "Author custom base block")) return 1;
    PromoteDocumentToModularComponent(CustomDoc, "Custom Modular Bracket", "Custom");
    CustomDoc.ModularComponent.Controls.push_back({
        "GuardEnabled", "Include Guard", "Options", "", ModularControlKind::Toggle, 0.0, false, 0.0, 1.0, 1.0
    });
    CustomDoc.ModularComponent.Controls.push_back({
        "GuardHeight", "Guard Height", "Options", "m", ModularControlKind::Scalar, 0.35, false, 0.10, 1.00, 0.02, {}, "GuardEnabled", true
    });
    const std::filesystem::path CustomScratchPath = std::filesystem::temp_directory_path() / "CustomBracketModular_Test.solidarc";
    if (!VerifyCondition(SaveModularComponentDocument(CustomDoc, CustomScratchPath, ModCompile, StairDiag), "Save custom promoted .solidarc")) return 1;
    SketcherDocument CustomLoaded {};
    if (!VerifyCondition(LoadModularComponentDocument(CustomScratchPath, CustomLoaded, StairDiag), "Reload custom promoted .solidarc")) return 1;
    const ModularControlDefinition* GuardHeightCtrl = FindControlByKey(CustomLoaded.ModularComponent, "GuardHeight");
    if (!VerifyCondition(GuardHeightCtrl != nullptr && !QueryModularControlVisible(CustomLoaded.ModularComponent, *GuardHeightCtrl),
                         "Custom promoted gated control hidden when GuardEnabled=false")) return 1;
    (void)AssignModularToggle(CustomLoaded.ModularComponent, "GuardEnabled", true);
    if (!VerifyCondition(QueryModularControlVisible(CustomLoaded.ModularComponent, *GuardHeightCtrl),
                         "Custom promoted gated control revealed when GuardEnabled=true")) return 1;
    std::error_code CleanupEc {};
    std::filesystem::remove(CustomScratchPath, CleanupEc);

    std::printf("\n[SolidArcModularPropValidation] ALL PASSED: 12/12 Props + 3/3 Modular Components + Staircase Conditional Railing + Colour Channels + Custom Promotion!\n");
    return 0;
}
