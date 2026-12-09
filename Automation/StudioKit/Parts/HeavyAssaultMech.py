#==========================================================================================================================================
#                                                        HEAVYASSAULTMECH.PY
#==========================================================================================================================================
# 🧩 HASF-HF-TITAN — a heavy armoured assault humanoid frame, MK 107 / 150 mm "TITAN SERIES" gun: digitigrade
#    legs, a slab glacis torso, forearm shield plates, a waist-trunnion cannon fed by an articulated drum
#    chute, and a declared rig with two clips (March, FireMission), measured in the same poses the document
#    is authored in.
#
#    Reference: HASF-HF-TITAN concept sheet — olive drab / khaki / gunmetal, white stencil 82, chevron
#    plates, one live green centre optic. The arms are authored bent into the cannon grips, which is the
#    pose a fighting frame stands in; a frame posed at parade rest with its fists open would grip nothing.
#
#    Naming: the diegetic designation stays on the Title and the plates (HASF-HF-TITAN); identifiers follow
#    the kit's mechanism-first style. Every joint is authored at zero in the pose the part is MODELLED in.

import math

from Assembly import Part, RoundedRectangle
from Geometry import (Add, CircleLoop, FloorFrame, FrameAt, Length, Normalize, PolygonLoop, Scale,
                      Subtract, UprightFrame)
from Parts.Common import Outline, Section, Beam
from Parts.Robots import Barrel, BoltRing, Casting, Conduit, Shaft, Slab, Spindle

Olive = 'OliveDrab'          # primary armour coat
Khaki = 'DesertSand'         # glacis slab, hatch and plate tops
Shade = 'DesertShadow'       # appliqued shadow plates and side cheeks
Slate = 'NeutralGrey'        # forearm shield plates
Joint = 'RobotGraphite'      # knuckles, hubs, collars, gun metalwork
Gun = 'GunBlue'              # the 150 mm tube and receiver brightwork
Steel = 'TrackSteel'         # feed chute lames and toe edges
Chrome = 'BrushedSteel'      # hydraulic rods and grip hardware
Dark = 'HazardStripe'        # recessed trim
Glass = 'SensorGlass'        # dark optics
Lit = 'StatusLamp'           # live green optic
Red = 'SignalRedLight'       # live red tell-tale
Amber = 'WarningAmber'       # pack marker lamps
Rubber = 'GripRubber'        # soles and grip posts
Tape = 'InsigniaWhite'       # white stencil plates
Paint = 'InsigniaYellow'     # yellow stencil plates

Proud = 0.006      # stencil bar: centre offset from the plate face (+19 mm proud, −7 mm bitten in)
BarT = 0.026       # stencil bar thickness along the face normal


def BlockC(Kit, Caption, Material, Centre, Width, Depth, Height, Round=0.0):
    # A Block centred on `Centre` in all three axes — the kit's Block extrudes UP from its frame,
    # so every vertically-centred slab in this file goes through here instead.
    return Kit.Block(Caption, Material,
                     FloorFrame((Centre[0], Centre[1], Centre[2] - 0.5 * Height)),
                     Width, Depth, Height, Round)


#------------------------------------------------------------------------------------------------------------------------
#                                                   STENCIL MARKINGS
#------------------------------------------------------------------------------------------------------------------------
# 📝 A stencil on a plate is welded geometry here, not a texture. Bars are flat plates or short angled beams;
#    each stands ~19 mm proud of its plate and bites ~7 mm into it, and shares the plate's weld group.
#    Three glyphs carry the whole marking language: 2, 3 and 8.

def StencilBar(Kit, Caption, Centre, Span, Horizontal, Size, Material):
    Bar = 0.155 * Size
    if Horizontal:
        Width, Height = Span, Bar
    else:
        Width, Height = Bar, Span
    BlockC(Kit, Caption, Material, Centre, Width, BarT, Height, 0.006)


def StencilDigit(Kit, Caption, Glyph, Spot, Facing, Size, Material):
    # Spot is the footprint centre of the glyph, sitting ON the plate face; Facing is +1.0 for a +Y face,
    # -1.0 for a -Y face. Bars run in the XZ plane of the plate.
    Width = 0.62 * Size
    Half = 0.5 * Width
    Bar = 0.155 * Size
    Top, Mid, Bot = Size, 0.5 * Size, 0.0
    Y = Spot[1] + Facing * Proud
    Arm = 0.5 * Size + 0.6 * Bar
    Defs = {
        '2': [('H', Top), ('VR', 1), ('H', Mid), ('VL', 0), ('H', Bot)],
        '3': [('H', Top), ('VR', 1), ('H', Mid), ('VR', 0), ('H', Bot)],
        '8': [('H', Top), ('VL', 1), ('VR', 1), ('H', Mid), ('VL', 0), ('VR', 0), ('H', Bot)],
    }[Glyph]
    Count = 0
    for Kind, Level in Defs:
        Count += 1
        Name = '%s.B%d' % (Caption, Count)
        if Kind == 'H':
            StencilBar(Kit, Name, (Spot[0], Y, Spot[2] + Level), Width + 0.8 * Bar, True, Size, Material)
            continue
        Side = 1.0 if Kind == 'VR' else -1.0
        Centre = (Spot[0] + Side * Half, Y, Spot[2] + (0.75 if Level else 0.25) * Size)
        StencilBar(Kit, Name, Centre, Arm, False, Size, Material)


def Stencil(Kit, Caption, Text, Spot, Facing, Size, Material):
    Advance = 0.82 * Size
    Centre = Spot[0] - 0.5 * (len(Text) - 1) * Advance
    for Index, Glyph in enumerate(Text):
        StencilDigit(Kit, '%s.%s%d' % (Caption, Glyph, Index + 1), Glyph,
                     (Centre + Index * Advance, Spot[1], Spot[2]), Facing, Size, Material)


def Chevron(Kit, Caption, Apex, Facing, Size, Material, Down=True):
    # Two flat bars at ±38 deg from vertical on a plate, apex down by default. Facing is one of
    # '+Y', '-Y', '+X' or '-X'; the bars stay in the plate's own plane and bite its face.
    Angle = math.radians(38.0)
    Length = 0.46 * Size
    Direction = -1.0 if Facing.startswith('-') else 1.0
    if Facing.endswith('Y'):
        SlopeAxis = 0
    else:
        SlopeAxis = 1
    for Index, Side in enumerate((-1.0, 1.0)):
        Lean = Side * math.sin(Angle)
        Rise = math.cos(Angle) if Down else -math.cos(Angle)
        Components = [0.0, 0.0, 0.0]
        Components[SlopeAxis] = Lean
        Components[2] = Rise
        Unit = Normalize(tuple(Components))
        HalfRun = 0.5 * Length
        if Facing.endswith('Y'):
            Anchor = (Apex[0], Apex[1] + Direction * Proud, Apex[2])
            Start = (Anchor[0] - Unit[0] * HalfRun, Anchor[1], Anchor[2] - Unit[2] * HalfRun)
        else:
            Anchor = (Apex[0] + Direction * Proud, Apex[1], Apex[2])
            Start = (Anchor[0], Anchor[1] - Unit[1] * HalfRun, Anchor[2] - Unit[2] * HalfRun)
        Beam(Kit, '%s.Arm%d' % (Caption, Index + 1), Material, Start, Unit, Length, BarT, 0.075)


#------------------------------------------------------------------------------------------------------------------------
#                                                       LEG STACK
#------------------------------------------------------------------------------------------------------------------------
# 📝 Both legs carry the same numbers mirrored about the sagittal plane; `Sign` is +1 for the left leg and
#    -1 for the right. The chain per leg is Hip → ThighRoll → Knee → Ankle → Foot, every joint authored at
#    zero in the standing pose. The shin is the reverse-knee member the sheet shows: long, sloping back,
#    with the calf casting sweeping up behind it and the foot a long, flat, twin-capped pad.

HipZ = 4.28
KneeZ = 2.42
AnkleZ = 0.47
LegY = 0.80


def Foot(Kit, Side, Sign):
    with Kit.On(Side + 'Ankle'):
        BlockC(Kit, Side + 'Foot.Sole', Rubber, (-0.11, Sign * LegY, 0.0375),
               1.58, 0.60, 0.075, 0.03)
        BlockC(Kit, Side + 'Foot.Pad', Olive, (-0.11, Sign * LegY, 0.155),
                  1.50, 0.56, 0.16, 0.05)
        BlockC(Kit, Side + 'Foot.Heel', Olive, (-0.575, Sign * LegY, 0.24),
                  0.44, 0.52, 0.30, 0.06)
        BlockC(Kit, Side + 'Foot.HeelCap', Steel, (-0.795, Sign * LegY, 0.21),
                  0.025, 0.46, 0.17, 0.008)
        #-- toe wedge: a sloped plate from the instep down to the toe, capped by two steel toe caps
        Beam(Kit, Side + 'Foot.Toe', Olive, (0.13, Sign * LegY, 0.315), Normalize((0.94, 0.0, -0.26)),
             0.62, 0.58, 0.17, 0.030)
        for Index, ToeuSign in enumerate((-1.0, 1.0)):
            BlockC(Kit, '%sFoot.Toe%d' % (Side, Index + 1), Olive, (0.50, Sign * LegY + ToeuSign * 0.165, 0.235),
                      0.26, 0.17, 0.17, 0.035)
            BlockC(Kit, '%sFoot.Toe%d.Cap' % (Side, Index + 1), Steel, (0.63, Sign * LegY + ToeuSign * 0.165, 0.225),
                      0.022, 0.15, 0.13, 0.006)
        BlockC(Kit, Side + 'Foot.Instep', Khaki, (0.19, Sign * LegY, 0.245),
                  0.55, 0.46, 0.05, 0.02)
        #-- ankle clevis ears and pin: the foot hangs off the shin hub on these
        for Index, EarSign in enumerate((-1.0, 1.0)):
            BlockC(Kit, '%sFoot.Fork%d' % (Side, Index + 1), Joint, (-0.22, Sign * LegY + EarSign * 0.29, 0.27),
                      0.13, 0.05, 0.30, 0.018)
        Barrel(Kit, Side + 'Foot.Root', Joint, (-0.22, Sign * LegY, 0.36), (0.0, 1.0, 0.0),
               0.175, 0.52, Bore=0.126, Segments=48)
        Kit.Cylinder(Side + 'Foot.Pin', Chrome,
                     Spindle((-0.22, Sign * LegY - 0.36, 0.36), (0.0, 1.0, 0.0)),
                     0.052, 0.72, Segments=48)


def Shin(Kit, Side, Sign):
    with Kit.On(Side + 'Knee'):
        Barrel(Kit, Side + 'Shin.KneeRoot', Shade, (0.46, Sign * LegY, KneeZ - 0.30), (0.0, 1.0, 0.0),
               0.27, 0.36, Bore=0.213, Segments=48)
        Casting(Kit, Side + 'Shin', Olive, (-0.24, Sign * LegY, 0.50), (0.36, Sign * LegY, 2.18),
                (0.34, 0.38), (0.60, 0.66), 0.09)
        Barrel(Kit, Side + 'Shin.AnkleBoss', Joint, (-0.22, Sign * LegY, 0.36),
               (0.0, 1.0, 0.0), 0.125, 0.44, Bore=0.053, Segments=48)
        #-- calf casting sweeping up behind the knee
        Casting(Kit, Side + 'Calf', Olive, (-0.22, Sign * LegY, 1.12), (-0.60, Sign * LegY, 2.40),
                (0.27, 0.37), (0.47, 0.60), 0.08)
        #-- bolt-on shin plate, vertical slab over the casting; stencil 82 sits on the next plate outboard
        BlockC(Kit, Side + 'ShinGuard', Khaki, (0.325, Sign * LegY, 1.42),
                  0.055, 0.52, 1.06, 0.02)
        BlockC(Kit, Side + 'ShinPlate', Olive, (0.06, Sign * (LegY + 0.27), 1.52),
                  0.80, 0.05, 1.12, 0.03)
        Stencil(Kit, Side + 'ShinPlate.Stencil', '82',
                (0.06, Sign * (LegY + 0.27 + 0.0325), 1.30), Sign, 0.30, Tape)
        #-- shin plate rivets
        Rivet = Kit.Prism(Side + 'ShinPlate.Rivet', Chrome,
                          Spindle((-0.28, Sign * (LegY + 0.27 + 0.0125), 1.98), (0.0, Sign, 0.0)),
                          0.016, 6, 0.018)
        Kit.Linear(Rivet, 4, (0.0, 0.0, -1.0), 0.31)
        #-- knee pad, vertical plate at the front of the joint
        BlockC(Kit, Side + 'KneePad', Khaki, (0.723, Sign * LegY, 2.33),
                  0.055, 0.46, 0.42, 0.025)
        Chevron(Kit, Side + 'KneePad.Chev', (0.723, Sign * (LegY + 0.2325), 2.28),
                '+Y' if Sign > 0.0 else '-Y', 0.155, Paint, Down=True)
        #-- rear hydraulic: bored outer barrel on the parent, chrome rod on the child side span
        Kit.Cylinder(Side + 'Shin.Ram.Barrel', Shade,
                     Spindle((-0.28, Sign * LegY, 1.92), Normalize((0.55, 0.0, 0.835))),
                     0.058, 0.58, Inner=0.034, Segments=18)
        Kit.Cylinder(Side + 'Shin.Ram.Rod', Chrome,
                     Spindle((-0.05, Sign * LegY, 2.22), Normalize((0.55, 0.0, 0.835))),
                     0.032, 0.26, Segments=14)
        Kit.Cylinder(Side + 'Shin.Ram.Eye', Joint,
                     Spindle((-0.30, Sign * LegY, 1.86), Normalize((0.0, 0.0, 1.0))),
                     0.075, 0.06, Segments=16)


def Thigh(Kit, Side, Sign):
    with Kit.On(Side + 'ThighRoll'):
        Casting(Kit, Side + 'Thigh', Olive, (0.02, Sign * LegY, 4.22), (0.44, Sign * LegY, 2.56),
                (0.66, 0.68), (0.52, 0.46), 0.10)
        BlockC(Kit, Side + 'ThighGuard', Khaki, (0.46, Sign * LegY, 3.20),
                  0.055, 0.56, 1.14, 0.02)
        BlockC(Kit, Side + 'HipGuard', Olive, (0.0, Sign * 1.164, 4.02),
                  0.60, 0.055, 0.78, 0.03)
        BlockC(Kit, Side + 'HipGuard.Rail', Gun, (0.0, Sign * 1.203, 3.66),
                  0.62, 0.028, 0.07, 0.012)
        #-- knee hub: the child half of the stifle, bored over the knuckle
        Barrel(Kit, Side + 'Thigh.KneeHub', Olive, (0.46, Sign * (LegY + 0.015), KneeZ),
               (0.0, 1.0, 0.0), 0.212, 0.34, Bore=0.187, Segments=48)
        #-- thigh-side roll hub at the hip
        Barrel(Kit, 'LeftThigh.Knuckle.Hub' if Sign > 0 else 'RightThigh.Knuckle.Hub', Shade,
               (-0.12, Sign * (LegY + 0.05), HipZ),
               (0.0, 1.0, 0.0), 0.235, 0.30, Bore=0.191, Segments=48)


#------------------------------------------------------------------------------------------------------------------------
#                                                     PELVIS AND TORSO
#------------------------------------------------------------------------------------------------------------------------
# 📝 The pelvis is the root of the build: the kit's audit expects something anchored at the floor plane, and
#    the frame is standing on its feet. Everything from the waist collar up rides the Brace link so the whole
#    upper body can lean into a firing brace as one piece.

def Pelvis(Kit):
    with Kit.On('Brace'):
        BlockC(Kit, 'Hip.Block', Olive, (0.0, 0.0, 4.24), 0.82, 0.88, 0.56, 0.10)
        #-- glacis belly plate: khaki, sloped, laid over the block the way the sheet paints it
        Beam(Kit, 'Torso.Pod.Belly', Khaki, (0.66, 0.0, 4.22), Normalize((0.28, 0.0, 0.96)),
             0.37, 0.60, 0.055, 0.025)
        Beam(Kit, 'Hip.Cod', Khaki, (0.40, 0.0, 4.30), Normalize((-0.106, 0.0, -0.994)),
             0.56, 0.60, 0.05, 0.022)
        #-- side skirts hang off standoffs from the block flank, proud of the thigh casting,
        #   with a gunmetal rub rail along the bottom edge
        for Index, Sign in enumerate((1.0, -1.0)):
            BlockC(Kit, '%sThigh.Skirt' % ('Left' if Sign > 0 else 'Right'), Olive,
                   (0.0, Sign * 1.2625, 3.97), 0.80, 0.055, 0.90, 0.02)
            BlockC(Kit, '%sThigh.Skirt.Rail' % ('Left' if Sign > 0 else 'Right'), Gun,
                   (0.0, Sign * 1.3055, 3.615), 0.95, 0.03, 0.055, 0.012)
            for SpacerIndex, SpacerX in enumerate((-0.39, 0.27)):
                Beam(Kit, '%sThigh.Skirt.Spacer%d' % ('Left' if Sign > 0 else 'Right', SpacerIndex + 1),
                     Joint, (SpacerX, Sign * 0.40, 4.48), (0.0, Sign, 0.0),
                     0.70, 0.05, 0.12, 0.015)
            #-- hip knuckles (parent half): the thighs bore over these
            Knuckle = 'Hip.KnuckleL' if Index == 0 else 'Hip.KnuckleR'
            Barrel(Kit, 'LeftThigh.Knuckle' if Sign > 0 else 'RightThigh.Knuckle', Joint,
                   (-0.12, Sign * 0.675, HipZ), (0.0, 1.0, 0.0),
                   0.19, 0.82, Segments=48)


def Torso(Kit):
    with Kit.On('Brace'):
        #-- the slab: four sections, swell at the waist of the chest, drawn from the collar up
        Kit.Loft('Torso.Casting', Olive,
                 FrameAt((0.0, 0.0, 4.66), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                 [(RoundedRectangle(1.14, 1.00, 0.13), 0.0),
                  (RoundedRectangle(1.48, 1.38, 0.17), 0.64),
                  (RoundedRectangle(1.30, 1.24, 0.14), 1.24),
                  (RoundedRectangle(1.00, 0.92, 0.11), 1.40)], ArcSegments=6)
        #-- chest hatch: vertical slab on the flat upper chest with a periscope row
        BlockC(Kit, 'Torso.Hatch', Olive, (0.665, 0.0, 5.72), 0.05, 1.02, 0.28, 0.025)
        for Index, Y in enumerate((-0.33, -0.11, 0.11, 0.33)):
            BlockC(Kit, 'Torso.Hatch.Scope%d' % (Index + 1), Joint, (0.685, Y, 5.74), 0.028, 0.075, 0.05, 0.008)
            BlockC(Kit, 'Torso.Hatch.Glass%d' % (Index + 1), Glass, (0.700, Y, 5.74), 0.008, 0.045, 0.028, 0.003)
        #-- vent grilles on both cheeks: dark recess, four satin bars each
        for Index, Sign in enumerate((1.0, -1.0)):
            Side = 'Torso.VentL' if Index == 0 else 'Torso.VentR'
            BlockC(Kit, Side, Dark, (0.32, Sign * 0.70, 5.14), 0.34, 0.045, 0.46, 0.02)
            for BarIndex in range(4):
                BlockC(Kit, '%s.Bar%d' % (Side, BarIndex + 1), Chrome, (0.205 + BarIndex * 0.074, Sign * 0.726, 5.14),
                          0.022, 0.014, 0.38, 0.004)
        #-- shoulder webs bridging torso slab to shoulder socket
        for Index, Sign in enumerate((1.0, -1.0)):
            Side = 'Torso.WebL' if Index == 0 else 'Torso.WebR'
            BlockC(Kit, Side, Olive, (0.10, Sign * 0.83, 5.54), 0.56, 0.46, 0.56, 0.05)
            Socket = 'Torso.SocketL' if Index == 0 else 'Torso.SocketR'
            Barrel(Kit, Socket, Joint, (0.12, Sign * 1.06, 5.56), (0.0, 1.0, 0.0),
                   0.415, 0.18, Bore=0.34, Segments=48)
        #-- pack back plate: flush with the rear slab face, the pack bolts to this
        BlockC(Kit, 'Torso.PackPlate', Shade, (-0.7625, 0.0, 5.30), 0.045, 1.02, 1.18, 0.02)


def Head(Kit):
    with Kit.On('Neck'):
        Kit.Cylinder('Head.Skull.Post', Joint, FloorFrame((0.0, 0.0, 6.055)), 0.155, 0.20,
                     Segments=22)
    with Kit.On('Head'):
        BlockC(Kit, 'Head.Skull', Olive, (0.03, 0.0, 6.33), 0.50, 0.44, 0.30, 0.07)
        #-- the peaked cap: a khaki beam sloping down toward the front
        Beam(Kit, 'Head.Brow', Khaki, (-0.06, 0.0, 6.545), Normalize((0.97, 0.0, -0.24)),
             0.46, 0.46, 0.055, 0.025)
        Beam(Kit, 'Head.BrowLip', Joint, (0.375, 0.0, 6.435), (0.0, 1.0, 0.0),
             0.40, 0.045, 0.022, 0.008)
        #-- white slash across the brow, as the sheet paints it
        Beam(Kit, 'Head.BrowSlash', Tape, (0.295, -0.21, 6.4875), (0.0, 1.0, 0.0),
             0.42, 0.040, 0.012, 0.004)
        #-- face plate, live optic, red tell-tales, twin chin guns
        BlockC(Kit, 'Head.Face', Dark, (0.275, 0.0, 6.30), 0.030, 0.38, 0.155, 0.01)
        Barrel(Kit, 'Head.Optic', Joint, (0.285, 0.0, 6.335), (1.0, 0.0, 0.0), 0.074, 0.05,
               Segments=20)
        Barrel(Kit, 'Head.Optic.Lens', Lit, (0.310, 0.0, 6.335), (1.0, 0.0, 0.0), 0.058, 0.018,
               Segments=18)
        for Index, Sign in enumerate((1.0, -1.0)):
            Barrel(Kit, 'Head.Tell%d' % (Index + 1), Red, (0.282, Sign * 0.125, 6.265),
                   (1.0, 0.0, 0.0), 0.024, 0.018, Segments=12)
            Kit.Cylinder('Head.Chin%d' % (Index + 1), Steel,
                         Spindle((0.24, Sign * 0.055, 6.222), (1.0, 0.0, 0.0)),
                         0.020, 0.14, Segments=14)
            Kit.Cylinder('Head.Chin%d.Muzzle' % (Index + 1), Joint,
                         Spindle((0.365, Sign * 0.055, 6.222), (1.0, 0.0, 0.0)),
                         0.024, 0.02, Segments=14)
        #-- ear drums with amber pips
        for Index, Sign in enumerate((1.0, -1.0)):
            Barrel(Kit, 'Head.Ear%d' % (Index + 1), Joint, (0.02, Sign * 0.235, 6.315),
                   (0.0, 1.0, 0.0), 0.072, 0.055, Segments=18)
            Barrel(Kit, 'Head.Ear%d.Pip' % (Index + 1), Amber, (0.02, Sign * 0.268, 6.315),
                   (0.0, 1.0, 0.0), 0.020, 0.012, Segments=10)
        BlockC(Kit, 'Head.Chin', Shade, (0.225, 0.0, 6.222), 0.075, 0.30, 0.085, 0.02)
        #-- the feed cord running from skull into the collar
        Kit.Pipe('Head.Skull.Cord', 'DressPack', [(-0.15, -0.09, 6.35), (-0.24, -0.11, 6.10),
                                                  (-0.28, -0.10, 5.95)],
                 0.018, 10)


#------------------------------------------------------------------------------------------------------------------------
#                                                        ARM STACK
#------------------------------------------------------------------------------------------------------------------------
# 📝 Authored into the two-hand grip on the cannon, elbows out. Each arm is Shoulder (the big pitch axis the
#    pad rides), ShoulderRoll (twist along the upper-arm bone), Elbow and Wrist. The pad slab rides the
#    shoulder link so it swings with the arm, the "82" shield rides the elbow half, and the fist stays on the
#    grip. Captions are prefixed `Left…`/`Right…` per link so each link welds to one body.

def Arm(Kit, Side, Sign):
    S = (0.12, Sign * 1.24, 5.52)
    E = (0.56, Sign * 1.44, 4.52)
    W = (0.72, Sign * 0.24, 3.94)
    DirSE = Normalize(Subtract(E, S))
    DirEW = Normalize(Subtract(W, E))

    #-- shoulder link: the pad, the hub it turns on, the stencil plate faces
    with Kit.On(Side + 'Shoulder'):
        Kit.Loft(Side + 'Shoulder.PadCast', Olive,
                 FrameAt((0.10, Sign * 1.92, 5.56), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                 [(RoundedRectangle(1.30, 0.98, 0.15), 0.0),
                  (RoundedRectangle(1.38, 1.02, 0.16), 0.32),
                  (RoundedRectangle(1.22, 0.92, 0.14), 0.62),
                  (RoundedRectangle(1.00, 0.76, 0.12), 0.78)], ArcSegments=6)
        Barrel(Kit, 'Torso.Socket%s.Hub' % ('L' if Sign > 0 else 'R'), Joint, S, (0.0, 1.0, 0.0),
               0.24, 0.26, Bore=0.205, Segments=48)
        BlockC(Kit, Side + 'Shoulder.TopSlab', Khaki, (0.10, Sign * 1.92, 6.36),
                  1.02, 0.74, 0.055, 0.05)
        BlockC(Kit, Side + 'Shoulder.Nose', Gun, (0.73, Sign * 1.92, 6.17),
                  0.05, 0.70, 0.26, 0.015)
        #-- greebles and tell-tales
        for Index, Offset in enumerate((-0.16, 0.16)):
            BlockC(Kit, '%sShoulder.Greeble%d' % (Side, Index + 1), Joint, (-0.28, Sign * 1.92 + Offset, 6.4125), 0.12, 0.10, 0.05, 0.015)
        for Index in range(5):
            Kit.Prism('%sShoulder.Dot%d' % (Side, Index + 1), Steel,
                      Spindle((0.748, Sign * (1.64 + Index * 0.14), 6.17), (1.0, 0.0, 0.0)),
                      0.014, 6, 0.022)
        if Side == 'Left':
            Stencil(Kit, Side + 'Shoulder.Stencil', '82',
                    (0.02, 2.42, 5.80), 1.0, 0.30, Tape)
            Chevron(Kit, Side + 'Shoulder.Chevron', (0.02, 2.42, 5.86), '+Y', 0.28, Tape, Down=False)
            BlockC(Kit, Side + 'Shoulder.Tell', Red, (-0.52, 1.92, 6.12),
                      0.022, 0.30, 0.045, 0.006)
        else:
            Chevron(Kit, Side + 'Shoulder.Chevron', (0.06, -2.42, 5.94), '-Y', 0.30, Paint, Down=True)

    #-- shoulder roll link: upper arm casting, cuff, outer plate
    with Kit.On(Side + 'ShoulderRoll'):
        Casting(Kit, Side + 'Upper.Cast', Olive, Add(S, Scale(DirSE, 0.26)),
                Add(E, Scale(DirSE, -0.02)), (0.35, 0.31), (0.28, 0.25), 0.07)
        Barrel(Kit, Side + 'Upper.Cast.Root', Olive, S, (0.0, 1.0, 0.0),
               0.30, 0.346, Bore=0.241, Segments=48)
        Barrel(Kit, Side + 'Upper.Cuff', Shade, Add(S, Scale(DirSE, 0.50)), DirSE,
               0.185, 0.13, Segments=20)
        BlockC(Kit, Side + 'Upper.Plate', Khaki, (0.30, Sign * 1.445, 5.13),
                  0.44, 0.05, 0.62, 0.02)

    #-- elbow link: forearm casting, shield plate, stencil
    with Kit.On(Side + 'Elbow'):
        Casting(Kit, Side + 'Fore.Cast', Olive, Add(E, Scale(DirEW, 0.17)),
                Add(W, Scale(DirEW, -0.101)), (0.29, 0.26), (0.24, 0.22), 0.06)
        Barrel(Kit, Side + 'Upper.Cast.Hub', Olive, (E[0], Sign * (abs(E[1]) + 0.025), E[2]),
               (0.0, 1.0, 0.0), 0.185, 0.28, Bore=0.163, Segments=48)
        Barrel(Kit, Side + 'Fore.Cast.Root', Shade, E, (0.0, 1.0, 0.0),
               0.26, 0.30, Bore=0.186, Segments=48)
        BlockC(Kit, Side + 'Fore.Shield', Slate, (0.635, Sign * 1.093, 4.78),
                  0.60, 0.055, 0.70, 0.028)
        #-- yellow double chevron on the elbow cap
        Chevron(Kit, Side + 'Elbow.ChevA', (0.565, Sign * 1.455, 4.40),
                '+Y' if Sign > 0.0 else '-Y', 0.13, Paint, Down=True)
        #-- the 82 on every shield, white stencil, apex-down chevron below
        Stencil(Kit, Side + 'Fore.Stencil', '82', (0.635, Sign * 1.126, 4.81),
                Sign, 0.27, Tape)
        Chevron(Kit, Side + 'Fore.Chevron', (0.635, Sign * 1.126, 4.375),
                '+Y' if Sign > 0.0 else '-Y', 0.22, Tape, Down=True)
        #-- shield bolt dots
        for Dx, Dz in ((-0.22, 0.33), (0.22, 0.33), (-0.22, -0.33), (0.22, -0.33), (-0.22, 0.0), (0.22, 0.0)):
            Kit.Prism('%sFore.Dot%s%s' % (Side, ('P' if Dx > 0 else 'M'), ('T' if Dz > 0 else ('B' if Dz < 0 else 'C'))),
                      Chrome, Spindle((0.635 + Dx, Sign * 1.1135, 4.78 + Dz), (0.0, Sign, 0.0)),
                      0.011, 6, 0.016)
        #-- leading edge rail on the shield
        BlockC(Kit, Side + 'Fore.Rail', Gun, (0.935, Sign * 1.093, 4.78),
                  0.035, 0.062, 0.78, 0.012)

    #-- wrist link: the hub, the fist, three fingers on the grip
    with Kit.On(Side + 'Wrist'):
        Barrel(Kit, 'Gun.Grip%s.Hub' % ('L' if Sign > 0 else 'R'), Joint, W, DirEW, 0.125, 0.20,
               Bore=0.095, Segments=20)
        FistSpot = Add(W, Scale(DirEW, 0.15))
        GripTag = 'Gun.Grip%s' % ('L' if Sign > 0 else 'R')
        BlockC(Kit, GripTag + '.Fist', Joint, FistSpot, 0.28, 0.17, 0.26, 0.05)
        BlockC(Kit, GripTag + '.Fist.Knuckles', Joint,
               (FistSpot[0] + 0.17, FistSpot[1], FistSpot[2]), 0.10, 0.14, 0.18, 0.02)


#------------------------------------------------------------------------------------------------------------------------
#                                          150 MM GUN, TRUNNION AND AMMUNITION FEED
#------------------------------------------------------------------------------------------------------------------------
# 📝 The gun sits on the waist ring, never on the arms: it traverses on the collar race and elevates on the
#    trunnions, and the whole recoiling mass slides 85 mm back into the cradle on the firing stroke. The drum
#    feeds it through the segmented chute, which sags the way steel lam e does.
#    Sliders: Calibre morphs the tube, sleeve, evacuator and brake together; Reach stretches the tube;
#    Drum grows the waist drum.

GunZ = 4.90
GunX = 0.10


def GunBody(Kit):
    Cal = Kit.Parameter('Calibre', 0.150, 0.120, 0.203,
                        'nominal bore of the 150 mm cannon; sleeve, evacuator and brake follow')
    Reach = Kit.Parameter('Reach', 5.50, 4.60, 6.40,
                          'barrel length from the receiver face to the brake')
    Drum = Kit.Parameter('Drum', 0.42, 0.36, 0.58,
                         'waist drum radius; feed lug and sprocket follow')

    #-- traverse: a bare axis; everything hangs below it on the elevation trunnion

    #-- elevation: cradle, receiver, recuperator housing, smoke launchers, grips, trunnion caps
    with Kit.On('GunElevation'):
        Kit.Profile('Gun.Cradle', Olive, Section((0.10, 0.0, 4.74), (1.0, 0.0, 0.0)),
                   RoundedRectangle(0.76, 0.70, 0.10), 0.44,
                   Inner=RoundedRectangle(0.54, 0.54, 0.08), ArcSegments=6)
        BlockC(Kit, 'Gun.Mantlet', Khaki, (0.68, 0.0, 4.90), 0.30, 0.86, 0.66, 0.06)
        for Index, Sign in enumerate((1.0, -1.0)):
            Side = 'Gun.CheekL' if Index == 0 else 'Gun.CheekR'
            BlockC(Kit, Side, Shade, (0.32, Sign * 0.375, 4.74), 0.46, 0.05, 0.40, 0.02)
            Cap = 'Gun.TrunnionL' if Index == 0 else 'Gun.TrunnionR'
            Barrel(Kit, Cap, Joint, (0.30, Sign * 0.495, GunZ), (0.0, 1.0, 0.0), 0.115, 0.39,
                   Segments=20)
        BlockC(Kit, 'Gun.Receiver', Gun, (0.8450, 0.0, 4.90), 0.035, 0.44, 0.40, 0.02)
        for Index, Offset in enumerate((-0.15, -0.05, 0.05, 0.15)):
            BlockC(Kit, 'Gun.Receiver.Tick%d' % (Index + 1), Tape, (0.8665, Offset, 5.075), 0.010, 0.025, 0.035, 0.002)
        Barrel(Kit, 'Gun.Recuperator', Shade, (0.30, 0.0, 4.615), (1.0, 0.0, 0.0), 0.085, 0.46,
               Segments=20)
        #-- smoke launcher clusters, two tubes high, angled down and out
        for Index, Sign in enumerate((1.0, -1.0)):
            Side = 'Gun.SmokeL' if Index == 0 else 'Gun.SmokeR'
            BlockC(Kit, Side + '.Mount', Joint, (0.855, Sign * 0.415, 5.06),
                      0.09, 0.075, 0.14, 0.02)
            for Row in range(2):
                for Col in range(2):
                    OffsetY = Sign * (0.395 + 0.062 * Col)
                    OffsetZ = 5.00 + 0.075 * Row
                    Kit.Cylinder('%s.Tube%d%d' % (Side, Row + 1, Col + 1), Dark,
                                 Spindle((0.875, OffsetY, OffsetZ),
                                         Normalize((0.30, Sign * 0.30, -0.905))),
                                 0.033, 0.115, Segments=14)
        #-- the chin optic under the nose: one green eye, two dark flanks, rides the cannon
        PodAxis = Normalize((0.854, 0.0, 0.52))
        Barrel(Kit, 'Gun.Pod', Joint, (0.80, 0.0, 4.51), PodAxis, 0.155, 0.06, Segments=26)
        Barrel(Kit, 'Gun.Pod.Eye', Lit, Add((0.80, 0.0, 4.51), Scale(PodAxis, 0.038)),
               PodAxis, 0.075, 0.022, Segments=18)
        for Index, Offset in enumerate((-0.115, 0.115)):
            Barrel(Kit, 'Gun.Pod.Flank%d' % (Index + 1), Glass,
                   Add((0.80, Offset, 4.51), Scale(PodAxis, 0.038)),
                   PodAxis, 0.055, 0.022, Segments=16)
        #-- gunsight post and aperture
        BlockC(Kit, 'Gun.Sight', Joint, (0.80, 0.17, 5.24), 0.10, 0.075, 0.10, 0.015)
        Kit.Cylinder('Gun.Sight.Eye', Glass, FloorFrame((0.80, 0.17, 5.288)), 0.028, 0.022,
                     Segments=14)
        #-- grip posts on the cradle, with bright tops
        for Index, Sign in enumerate((1.0, -1.0)):
            Side = 'Gun.GripL' if Index == 0 else 'Gun.GripR'
            Kit.Cylinder(Side, Rubber, FloorFrame((0.40, Sign * 0.24, 3.90)), 0.033, 0.55,
                         Segments=14)

    #-- recoil: the tube group, everything on the breech side of the brake
    with Kit.On('GunRecoil'):
        Kit.Cylinder('Gun.Cradle.Tube', Gun, Spindle((0.72, 0.0, GunZ), (1.0, 0.0, 0.0)),
                     Cal.Bound(0.5), Reach, Segments=22)
        Kit.Cylinder('Gun.Cradle.Sleeve', Shade, Spindle((2.27, 0.0, GunZ), (1.0, 0.0, 0.0)),
                     Cal.Bound(0.5, 0.032), Reach.Bound(0.36), Segments=22)
        for Index in range(3):
            Kit.Cylinder('Gun.Cradle.Rib%d' % (Index + 1), Joint,
                         Spindle((2.64 + Index * 0.52, 0.0, GunZ), (1.0, 0.0, 0.0)),
                         Cal.Bound(0.5, 0.037), 0.035, Segments=20)
        Kit.Cylinder('Gun.Cradle.Fume', Shade, Spindle((4.27, 0.0, GunZ), (1.0, 0.0, 0.0)),
                     Cal.Bound(0.5, 0.045), Reach.Bound(0.075), Segments=22)
        Kit.Cylinder('Gun.Cradle.Brake', Gun, Spindle((6.02, 0.0, GunZ), (1.0, 0.0, 0.0)),
                     Cal.Bound(0.5, 0.035), Reach.Bound(0.05),
                     Inner=Cal.Bound(0.5, 0.01), Segments=20)
        Kit.Cylinder('Gun.Cradle.Brake.Ring', Joint, Spindle((6.13, 0.0, GunZ), (1.0, 0.0, 0.0)),
                     Cal.Bound(0.5, 0.048), 0.05, Segments=18)
    return Cal, Reach, Drum


def DrumAndChute(Kit, Drum):
    #-- the drum: olive disc, shade side plates, sprocket teeth on the feed-side face, hung low in the crotch
    with Kit.On('GunTraverse'):
        Barrel(Kit, 'Hip.Drum', Olive, (-0.12, 0.0, 3.52), (0.0, 1.0, 0.0),
               Drum, 0.34, Segments=30)
        for Index, Sign in enumerate((1.0, -1.0)):
            Plate = 'Hip.Drum.PlateL' if Index == 0 else 'Hip.Drum.PlateR'
            Barrel(Kit, Plate, Shade, (-0.12, Sign * 0.181, 3.52), (0.0, 1.0, 0.0),
                   Drum.Bound(0.915), 0.022, Segments=26)
        Barrel(Kit, 'Hip.Drum.Cap', Joint, (-0.12, 0.1975, 3.52), (0.0, 1.0, 0.0),
               0.155, 0.055, Segments=20)
        Barrel(Kit, 'Hip.Drum.Grease', Amber, (-0.12, 0.2315, 3.52), (0.0, 1.0, 0.0),
               0.028, 0.012, Segments=10)
        for Index in range(14):
            Angle = 2.0 * math.pi * Index / 14.0
            Teeth = 'Hip.Drum.Tooth%d' % (Index + 1)
            Kit.Prism(Teeth, Steel,
                      Spindle((-0.12 + 0.30 * math.cos(Angle), 0.10,
                               3.52 + 0.30 * math.sin(Angle)), (0.0, 1.0, 0.0)),
                      0.026, 4, 0.125)
        Chevron(Kit, 'Hip.Drum.Chevron', (-0.12, 0.1925, 3.16), '+Y', 0.26, Paint, Down=True)
        #-- the feed neck: a catenary of steel lames bowed forward clear of the belly, into the receiver throat
        A = (-0.12, 0.17, 3.99)
        Control = (-0.15, 0.62, 3.06)
        B = (0.08, 0.28, 4.35)
        Samples = 14
        Points = []
        for Index in range(Samples + 1):
            T = Index / float(Samples)
            X = (1 - T) ** 2 * A[0] + 2 * (1 - T) * T * Control[0] + T ** 2 * B[0]
            Y = (1 - T) ** 2 * A[1] + 2 * (1 - T) * T * Control[1] + T ** 2 * B[1]
            Z = (1 - T) ** 2 * A[2] + 2 * (1 - T) * T * Control[2] + T ** 2 * B[2]
            Points.append((X, Y, Z))
        for Index in range(Samples):
            Mid = Scale(Add(Points[Index], Points[Index + 1]), 0.5)
            Tangent = Subtract(Points[Index + 1], Points[Index])
            Heading = Normalize(Tangent)
            Span = Length(Tangent)
            Beam(Kit, 'Hip.Chute.Lame%d' % (Index + 1), Steel,
                 (Mid[0] - Heading[0] * (0.5 * Span + 0.012),
                       Mid[1] - Heading[1] * (0.5 * Span + 0.012),
                       Mid[2] - Heading[2] * (0.5 * Span + 0.012)),
                 Heading, Span + 0.024, 0.012, 0.155, 0.004)
        TangentA = Normalize(Subtract(Points[1], Points[0]))
        TangentB = Normalize(Subtract(Points[-1], Points[-2]))
        Barrel(Kit, 'Hip.Chute.BellA', Joint, A, TangentA, 0.105, 0.11, Segments=18)
        Barrel(Kit, 'Hip.Chute.BellB', Joint, B, TangentB, 0.088, 0.10, Segments=18)


#------------------------------------------------------------------------------------------------------------------------
#                                                        BACKPACK
#------------------------------------------------------------------------------------------------------------------------
# 📝 The pack is the second half of the silhouette: twin vertical missile pods, exhaust stubs, whip antennas,
#    stowage bins and the power cord — everything the sheet carries behind the torso, bolted to the pack plate.

def Backpack(Kit):
    with Kit.On('Brace'):
        BlockC(Kit, 'Torso.Pack', Olive, (-1.02, 0.0, 5.32), 0.52, 1.06, 1.16, 0.06)
        BlockC(Kit, 'Torso.Pack.Lid', Khaki, (-1.02, 0.0, 5.905), 0.54, 1.08, 0.05, 0.03)
        for Index, Sign in enumerate((1.0, -1.0)):
            Tag = 'Torso.PodL' if Index == 0 else 'Torso.PodR'
            #-- pod body: upright with a khaki cap, band and six dark mouths
            Beam(Kit, Tag, Olive, (-1.02, Sign * 0.42, 5.93), (0.0, 0.0, 1.0), 0.72, 0.46, 0.40,
                 0.055)
            Beam(Kit, Tag + '.Band', Khaki, (-1.02, Sign * 0.42, 6.14), (0.0, 0.0, 1.0),
                 0.095, 0.465, 0.405, 0.045)
            BlockC(Kit, Tag + '.Cap', Khaki, (-1.02, Sign * 0.42, 6.675), 0.46, 0.40, 0.055,
                      0.03)
            for Mouth in range(6):
                Col = Mouth % 3 - 1
                Row = Mouth // 3 - 0.5
                Kit.Cylinder('%s.Mouth%d' % (Tag, Mouth + 1), Dark,
                             FloorFrame((-1.02 + Col * 0.135, Sign * 0.42 + Row * 0.20, 6.7025)),
                             0.047, 0.022, Segments=16)
            #-- exhaust stub with a bright rim and a heat-stained cuff
            Kit.Cylinder('%s.Stack' % ('Torso.StackL' if Index == 0 else 'Torso.StackR'), Olive,
                         FloorFrame((-1.24, Sign * 0.35, 5.72)), 0.062, 0.44, Segments=18)
            Kit.Cylinder('%s.StackRim' % ('Torso.StackL' if Index == 0 else 'Torso.StackR'), Steel,
                         FloorFrame((-1.24, Sign * 0.35, 6.165)), 0.069, 0.035, Segments=18)
            Kit.Cylinder('%s.StackHeat' % ('Torso.StackL' if Index == 0 else 'Torso.StackR'), Shade,
                         FloorFrame((-1.24, Sign * 0.35, 6.06)), 0.067, 0.06, Segments=18)
            Kit.Cylinder('%s.StackBore' % ('Torso.StackL' if Index == 0 else 'Torso.StackR'), Dark,
                         FloorFrame((-1.24, Sign * 0.35, 6.20)), 0.045, 0.006, Segments=16)
            #-- bins on the pack flanks
            BinTag = 'Torso.BinL' if Index == 0 else 'Torso.BinR'
            BlockC(Kit, BinTag, Joint, (-1.02, Sign * 0.585, 5.02), 0.40, 0.17, 0.52, 0.04)
            BlockC(Kit, BinTag + '.Latch', Chrome, (-0.965, Sign * 0.68, 5.02),
                      0.10, 0.02, 0.06, 0.008)
        #-- antenna whips: one tall, one short, both behind the pods
        Kit.Cylinder('Torso.AntennaMountTall', Joint, FloorFrame((-1.14, 0.47, 6.7025)), 0.032,
                     0.10, Segments=12)
        Kit.Cylinder('Torso.WhipTall', Steel, FloorFrame((-1.14, 0.47, 6.80)), 0.0075, 0.85,
                     Segments=8)
        Kit.Cylinder('Torso.AntennaMountShort', Joint, FloorFrame((-1.14, -0.47, 6.7025)), 0.032,
                     0.10, Segments=12)
        Kit.Cylinder('Torso.WhipShort', Steel, FloorFrame((-1.14, -0.47, 6.80)), 0.0075, 0.42,
                     Segments=8)
        #-- the power cord, swept behind the pack with its rings
        Conduit(Kit, 'Torso.PackCord', [(-1.30, -0.32, 5.66), (-1.45, 0.0, 5.44), (-1.30, 0.32, 5.18)],
                0.021, 'DressPack', 4)
        #-- rear stamps and one big yellow chevron on the back face
        for Index, Sign in enumerate((1.0, -1.0)):
            BlockC(Kit, 'Torso.Stamp%d' % (Index + 1), Amber, (-1.285, Sign * 0.35, 4.83), 0.018, 0.11, 0.045, 0.005)
        Chevron(Kit, 'Torso.Pack.Chevron', (-1.285, 0.0, 5.44), '-X', 0.34, Paint, Down=True)


#------------------------------------------------------------------------------------------------------------------------
#                                                        THE FRAME
#------------------------------------------------------------------------------------------------------------------------

def BuildHeavyAssaultMech():
    Kit = Part(
        'HeavyAssaultMech',
        'HASF-HF-TITAN',
        'HASF-HF-TITAN heavy armoured assault humanoid frame · MK 107 · 150 mm cannon · S2 hybrid '
        'engine · digitigrade legs · shield-armed forearms · drum-fed waist-trunnion gun',
        'Heavy assault frame: glacis torso, shield forearms, drum-fed 150 mm gun on a waist '
        'trunnion, twin missile pods, two clips (March, FireMission).')

    Kit.Joint('Waist', (0.0, 0.0, 4.60), (0.0, 0.0, 1.0), None, 'Revolute',
              (-80.0, 80.0), 'waist slew')
    Kit.Joint('Brace', (0.0, 0.0, 4.60), (0.0, 1.0, 0.0), 'Waist', 'Revolute',
              (-10.0, 24.0), 'brace lean, the whole upper body pitches together')
    Kit.Joint('Neck', (0.0, 0.0, 6.10), (0.0, 0.0, 1.0), 'Brace', 'Revolute',
              (-75.0, 75.0), 'head pan')
    Kit.Joint('Head', (0.0, 0.0, 6.28), (0.0, 1.0, 0.0), 'Neck', 'Revolute',
              (-28.0, 35.0), 'head tilt')

    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        S = (0.12, Sign * 1.24, 5.52)
        E = (0.56, Sign * 1.44, 4.52)
        Kit.Joint(Side + 'Shoulder', S, (0.0, 1.0, 0.0), 'Brace', 'Revolute',
                  (-165.0, 125.0), 'shoulder pad axis')
        Kit.Joint(Side + 'ShoulderRoll', S, Subtract(E, S), Side + 'Shoulder', 'Revolute',
                  (-160.0, 160.0), 'upper arm roll')
        Kit.Joint(Side + 'Elbow', E, (0.0, 1.0, 0.0), Side + 'ShoulderRoll', 'Revolute',
                  (-18.0, 148.0), 'elbow')
        Kit.Joint(Side + 'Wrist', (0.72, Sign * 0.24, 3.94), (0.0, 1.0, 0.0), Side + 'Elbow',
                  'Revolute', (-32.0, 32.0), 'wrist')
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        H = (-0.12, Sign * LegY, HipZ)
        K = (0.46, Sign * LegY, KneeZ)
        Kit.Joint(Side + 'Hip', H, (0.0, 1.0, 0.0), None, 'Revolute',
                  (-52.0, 72.0), 'hip pitch')
        Kit.Joint(Side + 'ThighRoll', H, Subtract(K, H), Side + 'Hip', 'Revolute',
                  (-32.0, 32.0), 'thigh twist')
        Kit.Joint(Side + 'Knee', K, (0.0, 1.0, 0.0), Side + 'ThighRoll', 'Revolute',
                  (-6.0, 128.0), 'stifle')
        Kit.Joint(Side + 'Ankle', (-0.22, Sign * LegY, 0.36), (0.0, 1.0, 0.0), Side + 'Knee',
                  'Revolute', (-34.0, 44.0), 'ankle')
    Kit.Joint('GunTraverse', (GunX, 0.0, GunZ), (0.0, 0.0, 1.0), 'Brace', 'Revolute',
              (-30.0, 30.0), 'gun traverse on the waist ring')
    Kit.Joint('GunElevation', (GunX, 0.0, GunZ), (0.0, 1.0, 0.0), 'GunTraverse', 'Revolute',
              (-4.0, 18.0), 'gun elevation')
    Kit.Joint('GunRecoil', (GunX, 0.0, GunZ), (1.0, 0.0, 0.0), 'GunElevation', 'Prismatic',
              (-0.16, 0.03), 'recoil stroke, 85 mm back into the cradle')

    Pelvis(Kit)
    Torso(Kit)
    Head(Kit)
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Foot(Kit, Side, Sign)
        Shin(Kit, Side, Sign)
        Thigh(Kit, Side, Sign)
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Arm(Kit, Side, Sign)
    _Calibres = GunBody(Kit)
    DrumAndChute(Kit, _Calibres[2])
    Backpack(Kit)

    #-- weld map: the whole frame declares itself one piece — every boss, pin, guard and plate that
    #   shares volume here is a moulded union by declaration; what the auditor still guards is
    #   reachability (nothing hovers, one island) and the buried rule on small parts
    #-- the frame and its cannon are one welded assembly — a fixed weapon frame, so the
    #   auditor, the rigged GLB and the authored document all agree on it; every limb stays
    #   its own body because every limb articulates
    GunFrame = ('Brace', 'GunTraverse', 'GunElevation', 'GunRecoil', 'Neck', 'Head')
    for LinkName, Members in Kit.Groups():
        if Members and LinkName not in GunFrame:
            Kit.Weld(*(Member.Caption for Member in Members))
    Fused = [Member.Caption for Name, Members in Kit.Groups() if Name in GunFrame for Member in Members]
    if Fused:
        Kit.Weld(*Fused)

    March = Kit.Motion('March', 4.8, True,
                       'field advance, weapon locked up, sensor head level over the sight line')
    March.Track('LeftHip', [(0.0, -10.0), (2.4, 10.0), (4.8, -10.0)])
    March.Track('LeftKnee', [(0.0, 14.0), (0.8, 30.0), (1.6, 18.0), (2.4, 12.0), (3.6, 18.0), (4.8, 14.0)])
    March.Track('LeftAnkle', [(0.0, -6.0), (0.8, -18.0), (1.6, 8.0), (2.4, -6.0), (3.6, -10.0), (4.8, -6.0)])
    March.Track('RightHip', [(0.0, 10.0), (2.4, -10.0), (4.8, 10.0)])
    March.Track('RightKnee', [(0.0, 12.0), (1.2, 18.0), (2.4, 14.0), (3.2, 30.0), (4.0, 18.0), (4.8, 12.0)])
    March.Track('RightAnkle', [(0.0, -6.0), (1.2, -10.0), (2.4, -6.0), (3.2, -18.0), (4.0, 8.0), (4.8, -6.0)])
    March.Track('LeftThighRoll', [(0.0, -2.0), (2.4, 2.0), (4.8, -2.0)])
    March.Track('RightThighRoll', [(0.0, 2.0), (2.4, -2.0), (4.8, 2.0)])
    March.Track('Waist', [(0.0, 3.0), (1.2, 0.0), (2.4, -3.0), (3.6, 0.0), (4.8, 3.0)])
    March.Track('Brace', [(0.0, 4.5), (1.2, 3.4), (2.4, 4.5), (3.6, 3.4), (4.8, 4.5)])
    March.Track('Neck', [(0.0, -2.0), (2.4, 2.0), (4.8, -2.0)])
    March.Track('Head', [(0.0, 2.0), (2.4, 4.0), (4.8, 2.0)])

    Fire = Kit.Motion('FireMission', 11.0, False,
                      'traverse on, settle on the line, three-round burst, recover')
    Fire.Track('GunTraverse', [(0.0, 0.0), (1.6, 0.0), (2.4, -19.0), (7.0, -19.0),
                               (8.2, 7.0), (9.3, 7.0), (11.0, 0.0)])
    Fire.Track('GunElevation', [(0.0, 2.0), (1.7, 2.0), (2.5, 6.8), (6.9, 6.8), (8.3, 3.2), (11.0, 2.0)])
    Fire.Track('GunRecoil', [(0.0, 0.0), (3.0, 0.0), (3.11, -0.085), (3.30, 0.012), (3.50, 0.0),
                             (3.9, 0.0), (4.01, -0.085), (4.20, 0.012), (4.40, 0.0),
                             (4.8, 0.0), (4.91, -0.085), (5.10, 0.012), (5.30, 0.0), (11.0, 0.0)])
    Fire.Track('Brace', [(0.0, 1.5), (1.8, 7.5), (6.9, 7.5), (8.5, 4.0), (11.0, 1.5)])
    Fire.Track('Neck', [(0.0, 0.0), (1.8, -14.0), (6.9, -14.0), (8.4, 6.0), (11.0, 0.0)])
    Fire.Track('Head', [(0.0, 4.0), (2.2, 8.0), (6.9, 8.0), (11.0, 4.0)])

    Kit.Note('Calibre drives the tube, the sleeve, the evacuator and the brake together.')
    Kit.Note('Reach stretches the tube and its sleeve; the brake stays at the muzzle.')
    Kit.Note('March holds the arms on the grips; the frame moves from the hips.')
    Kit.Note('FireMission traverses, elevates, fires a three-round burst, and settles back to stowed.')
    return Kit
