using System;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using RimWorld;
using UnityEngine;
using Verse;

namespace Web;

/// <summary>What the page can ask the game to do. The project that uses the library names its scenes in its own class Scenes.</summary>
public static partial class Player
{
    private static Scene scene;
    public static void Main() => Defs.Load();

    [JSExport] internal static void Start(string name)
    {
        Find.TickManager = new TickManager();
        Current.Game = new Game();
        Effects.Clear();
        Plant.Hour = null;
        Plant.Lamps = false;
        Plant.Fed = null;
        Plant.Light = null;
        ProjectRimFactory.Drones.Pawn_Drone.Taken.Clear();
        scene = Scenes.Open(name);
        scene.Build();
        scene.Map.Floor.Build();
        Find.TickManager.Ticked = scene.Tick;
    }
    /// <summary>Runs the simulation for the given time and draws one frame.</summary>
    [JSExport] internal static void Frame(double seconds)
    {
        var ticks = Find.TickManager;
        ticks.Update((float)seconds, scene.Map);
        scene.Map.Draw();
        scene.Draw();
        Effects.Draw((float)seconds * ticks.TickRateMultiplier);
        Web.Frame.End();
    }
    /// <summary>Advances without drawing, for a scene that opens in the middle of its work.</summary>
    [JSExport] internal static void Skip(int ticks) => Find.TickManager.Step(ticks, scene.Map);
    [JSExport] internal static void Speed(double value) => Find.TickManager.TickRateMultiplier = (float)value;
    [JSExport] internal static void Set(string name, double value) => scene.Set(name, (float)value);
    [JSExport] internal static void Pointer(string kind, double x, double z) => scene.Pointer(kind, (float)x, (float)z);
    private static Thing Model(string def) => scene.Map.listerThings.AllThings.Where(t => t.def.defName == def)
        .OrderByDescending(t => t is ProjectRimFactory.SAL3.Things.Assemblers.Building_ProgrammableAssembler { DisplayOrder: not null }).First();
    /// <summary>Middle and side of the square that holds a device.</summary>
    [JSExport] internal static string Place(string def)
    {
        var thing = Model(def);
        var size = thing.Graphic.drawSize;
        return FormattableString.Invariant($"{thing.DrawPos.x} {thing.DrawPos.z} {Math.Max(size.x, size.y) * 1.04f}");
    }
    [JSExport] internal static void Portrait(string def)
    {
        var thing = Model(def);
        thing.DynamicDrawPhaseAt(DrawPhase.Draw, thing.DrawPos);
        Web.Frame.End();
    }
    /// <summary>Where a camera that follows the scene should look.</summary>
    [JSExport] internal static string Focus() => FormattableString.Invariant($"{scene.Focus.x} {scene.Focus.z}");
    /// <summary>Values for the panel, as name=value lines.</summary>
    [JSExport] internal static string State() => string.Join('\n', scene.State().Select(s => s.Name + "=" + s.Value.ToString(CultureInfo.InvariantCulture)));
}
