/*============================================================================================================================================
                                                            LOBBYPOLICY.CPP
============================================================================================================================================*/
// 🧩 Declarative LobbyPolicy engine for single-level Studio Lobby selection inside AutoSpace

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Policies/LobbyPolicy.h"

#include <algorithm>

namespace AutoSpace
{

LobbyPolicy LobbyPolicyEngine::BuildDefault(StudioLobbyId Lobby) noexcept
{
    LobbyPolicy Policy {};
    Policy.SelectedLobby              = Lobby;
    // Fluid / volumetric smoke & particle clouds are disabled in Lobby 5 (Training Ground) for clean high-FPS driving
    Policy.EnableEngineParticles      = (Lobby != StudioLobbyId::StudioLobby5TrainingGround);
    Policy.LeaveBotanicalAndRockBlank = true;
    Policy.EnableStudioLightingRigs   = true;
    Policy.EnableCameraRigs           = true;
    Policy.EnableCrewProps            = true;
    Policy.EnableConfiguratorOrbit    = (Lobby != StudioLobbyId::StudioLobby5TrainingGround);
    Policy.EnableHeroVehiclePhysics   = true;
    Policy.ActiveCameraPresetIndex    = 0u;
    // Lobby 1 (Underwater Reef) keeps its underwater luminaire rigs but carries no camera rigs, crew props,
    // configurator orbit or live driving physics — a pure submerged environment showcase
    if (Lobby == StudioLobbyId::StudioLobby1UnderwaterReef)
    {
        Policy.EnableCameraRigs         = false;
        Policy.EnableCrewProps          = false;
        Policy.EnableConfiguratorOrbit  = false;
        Policy.EnableHeroVehiclePhysics = false;
    }
    ClampToSafeBounds(Policy);
    return Policy;
}

void LobbyPolicyEngine::ClampToSafeBounds(LobbyPolicy& InOutPolicy) noexcept
{
    const uint8_t Raw = static_cast<uint8_t>(InOutPolicy.SelectedLobby);
    if (Raw < 1u || Raw > 5u)
    {
        InOutPolicy.SelectedLobby = StudioLobbyId::StudioLobby1UnderwaterReef;
    }
    InOutPolicy.ActiveCameraPresetIndex = std::min(InOutPolicy.ActiveCameraPresetIndex, 5u);
    if (InOutPolicy.SelectedLobby == StudioLobbyId::StudioLobby5TrainingGround)
    {
        InOutPolicy.EnableEngineParticles = false;
    }
    if (InOutPolicy.SelectedLobby == StudioLobbyId::StudioLobby1UnderwaterReef)
    {
        // Submerged environment carries no hero vehicle — enforce physics & configurator orbit shutdown
        InOutPolicy.EnableHeroVehiclePhysics = false;
        InOutPolicy.EnableConfiguratorOrbit  = false;
    }
    // Standing constraint: rocks, plants, and leaves stay blank across single-level lobbies
    InOutPolicy.LeaveBotanicalAndRockBlank = true;
}

std::string_view LobbyPolicyEngine::QuerySlug(StudioLobbyId Lobby) noexcept
{
    switch (Lobby)
    {
        case StudioLobbyId::StudioLobby1UnderwaterReef: return "underwater-reef";
        case StudioLobbyId::StudioLobby3ForestStage:    return "studio-lobby-2";
        case StudioLobbyId::StudioLobby4RacingGarage:   return "studio-lobby-3";
        case StudioLobbyId::StudioLobby5TrainingGround: return "training-ground";
        case StudioLobbyId::StudioLobby2Cyclorama:
        default:                                        return "studio-lobby";
    }
}

std::string_view LobbyPolicyEngine::QueryLabel(StudioLobbyId Lobby) noexcept
{
    switch (Lobby)
    {
        case StudioLobbyId::StudioLobby1UnderwaterReef: return "Lobby 1 · Underwater Reef";
        case StudioLobbyId::StudioLobby3ForestStage:    return "Lobby 3 · Forest Stage";
        case StudioLobbyId::StudioLobby4RacingGarage:   return "Lobby 4 · Racing Garage";
        case StudioLobbyId::StudioLobby5TrainingGround: return "Lobby 5 · Training Ground";
        case StudioLobbyId::StudioLobby2Cyclorama:
        default:                                        return "Lobby 2 · Cyclorama";
    }
}

bool LobbyPolicyEngine::ParseLobbyId(std::string_view Text, StudioLobbyId& OutLobby) noexcept
{
    if (Text == "1" || Text == "lobby1" || Text == "lobby-1" || Text == "underwater-reef" ||
        Text == "reef" || Text == "underwater")
    {
        OutLobby = StudioLobbyId::StudioLobby1UnderwaterReef;
        return true;
    }
    if (Text == "2" || Text == "lobby2" || Text == "lobby-2" || Text == "studio-lobby" || Text == "cyclorama")
    {
        OutLobby = StudioLobbyId::StudioLobby2Cyclorama;
        return true;
    }
    if (Text == "3" || Text == "lobby3" || Text == "lobby-3" || Text == "studio-lobby-2" || Text == "forest")
    {
        OutLobby = StudioLobbyId::StudioLobby3ForestStage;
        return true;
    }
    if (Text == "4" || Text == "lobby4" || Text == "lobby-4" || Text == "studio-lobby-3" || Text == "garage")
    {
        OutLobby = StudioLobbyId::StudioLobby4RacingGarage;
        return true;
    }
    if (Text == "5" || Text == "lobby5" || Text == "lobby-5" || Text == "studio-lobby-4" ||
        Text == "training" || Text == "training-ground" || Text == "proving-ground")
    {
        OutLobby = StudioLobbyId::StudioLobby5TrainingGround;
        return true;
    }
    return false;
}

} // namespace AutoSpace
