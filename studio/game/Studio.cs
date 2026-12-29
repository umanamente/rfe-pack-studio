using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using System.Text;
using ProjectRimFactory.AutoMachineTool;
using ProjectRimFactory.Industry.Aquaculture;
using ProjectRimFactory.SAL3.Things.Assemblers;
using ProjectRimFactory.Skins;
using ProjectRimFactory.Skins.Layout;
using RimWorld;
using UnityEngine;
using Verse;

namespace Web;

/// <summary>One machine alone, in a state that the author of a pack chooses.</summary>
internal sealed class StudioScene() : Scene(20, 20)
{
    internal static string Look = "SalI";
    private const int At = 10, Job = 900;
    private static readonly string[] Products = ["Component", "Helmet", "MealSimple", "SculptureSmall", "Plasteel"];
    private Building machine, bench;
    private string state = "working";
    private int side, product;
    private float progress = -1;

    internal static ThingDef Shown => DefDatabase<MachineLookDef>.GetNamed(Look).Present.First();

    internal override void Build()
    {
        Map.Add(new FishTankRenderer(Map));
        Fill(new(0, 0, 20, 20), Concrete);
        // The goods lie there only for the machine.
        Goods.Get("Steel").graphicData.color = Color.clear;
        var recipe = Recipe("Make_Studio", Job, Products[product], 1, ("Steel", 1));
        // A S.A.L. assembler looks for its bench when it is built.
        if (typeof(Building_AutoMachineTool).IsAssignableFrom(Shown.thingClass))
        {
            var facing = new Rot4(side).FacingCell;
            var def = new ThingDef
            {
                defName = "StudioBench", label = "bench", thingClass = typeof(Building_WorkTable), size = new(3, 1), passability = Traversability.PassThroughOnly,
                graphicData = new() { texPath = "Site/Scenery/BenchMachine", drawSize = new(3.5f, 1.17f) }, comps = [new CompProperties_Breakdownable()],
            };
            bench = (Building)GenSpawn.Spawn(ThingMaker.MakeThing(def), new(At + facing.x, 0, At + facing.z), Map, new Rot4(side));
            recipe.workSkill = new() { defName = "Crafting" };
            ((Building_WorkTable)bench).billStack.Bills.Add(new() { recipe = recipe });
        }
        machine = (Building)Place(Shown.defName, At, At, side);
        if (machine is Building_ProgrammableAssembler assembler) assembler.BillStack.Bills.Add(new() { recipe = recipe });
        Apply();
    }
    private void Apply()
    {
        if (machine.GetComp<CompPowerTrader>() is { } power) power.PowerOn = state != "off";
        if (machine.GetComp<CompBreakdownable>() is { } part && part.BrokenDown != (state == "broken")) if (state == "broken") part.DoBreakdown(); else part.Repair();
        if (machine is Building_AutoMachineTool tool)
        {
            var other = bench.GetComp<CompBreakdownable>();
            if (other.BrokenDown != (state == "problem")) if (other.BrokenDown) other.Repair(); else other.DoBreakdown();
            tool.NotifyBenchConditionChanged();
        }
        foreach (var bill in (machine as Building_ProgrammableAssembler)?.BillStack.Bills ?? (bench as Building_WorkTable)?.billStack.Bills ?? []) bill.suspended = state == "idle";
        if (machine.GetComp<CompPowerBattery>() is { } battery) battery.SetStoredEnergyPct(state == "idle" ? 0 : progress < 0 ? 0 : progress);
        Map.mapDrawer.WholeMapChanged(0);
    }
    /// <summary>The share of the job, or the charge of a battery.</summary>
    private float Share => machine switch
    {
        Building_AutoMachineTool tool => tool.JobShare,
        Building_ProgrammableAssembler { DisplayOrder: { } order } => 1 - order.WorkLeft / Job,
        _ => machine.GetComp<CompPowerBattery>()?.StoredEnergyPct ?? 0,
    };
    internal override void Tick()
    {
        // Goods lie ready around the machine, and finished ones disappear.
        foreach (var thing in Map.listerThings.AllThings.Where(t => t.def.category == ThingCategory.Item && t.def.defName != "Steel").ToList()) thing.Destroy();
        if (Now % 30 == 0) foreach (var cell in GenAdj.CellsAdjacent8Way(machine))
            if (cell.GetThingList(Map).Count == 0) { GenSpawn.Spawn(Goods.Make("Steel", 5), cell, Map); break; }
        if (machine.GetComp<CompPowerBattery>() is { } battery && state != "idle" && state != "broken") battery.SetStoredEnergyPct(battery.StoredEnergyPct >= 1 ? 0 : battery.StoredEnergyPct + 1f / Job);
    }
    internal override void Set(string name, float value)
    {
        switch (name)
        {
            case "side": side = (int)value; Again(); break;
            case "product": product = (int)value; Again(); break;
            case "state": state = LayerProperties.States[(int)value]; Again(); break;
            // The job runs until it stands at this share.
            case "progress":
                progress = value;
                if (machine.GetComp<CompPowerBattery>() is { } battery) { battery.SetStoredEnergyPct(value); break; }
                if (Share > value) Again();
                for (int i = 0; i < Job * 2 && Share < value; i++) Find.TickManager.Step(1, Map);
                break;
        }
    }
    private void Again()
    {
        foreach (var thing in Map.listerThings.AllThings.ToList()) if (thing.Spawned) thing.DeSpawn();
        Build();
        if (state != "working" && state != "problem") return;
        for (int i = 0; i < 400 && Share <= 0; i++) Find.TickManager.Step(1, Map);
    }
    internal override IEnumerable<(string, float)> State()
    {
        yield return ("progress", Share);
    }
}

/// <summary>The page for authors of retexture packs. The mod itself reads, checks and draws the pack.</summary>
public static partial class Studio
{
    private const string Folder = "/pack";
    private static readonly List<string> Heard = new();

    /// <summary>Puts a file of the pack into the memory where the mod looks for it.</summary>
    [JSExport] internal static void Write(string path, byte[] data, double time)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        File.WriteAllBytes(path, data);
        File.SetLastWriteTimeUtc(path, DateTime.UnixEpoch.AddMilliseconds(time));
    }
    [JSExport] internal static void Delete(string path) { if (File.Exists(path)) File.Delete(path); }
    [JSExport] internal static void Clear() { if (Directory.Exists(Folder)) Directory.Delete(Folder, true); }

    /// <summary>Shows the pack from the page's memory on every machine.</summary>
    [JSExport] internal static string Open(string name)
    {
        Heard.Clear();
        Log.Heard = Heard.Add;
        SkinManager.Choose(SkinManager.Default, null);
        SkinManager.Packs.Clear();
        DefDatabase<SkinPackDef>.Add(new() { defName = "Pack", format = 1, modContentPack = new() { PackageIdPlayerFacing = name, Name = name, RootDir = Folder } });
        SkinManager.Packs.AddRange(SkinPack.FindAll());
        SkinManager.Choose(SkinManager.Default, name);
        SkinManager.Watch();
        return Messages();
    }
    /// <summary>Shows files that were written since the last call. Returns the messages of the mod about them.</summary>
    [JSExport] internal static string Watch()
    {
        Heard.Clear();
        SkinManager.Watch();
        return Messages();
    }
    private static string Messages() => string.Join('\n', Heard.Distinct());
    [JSExport] internal static void Choose(string look) => StudioScene.Look = look;
    /// <summary>Width and height of the machine's picture in cells.</summary>
    [JSExport] internal static string Size() => FormattableString.Invariant($"{StudioScene.Shown.graphicData.drawSize.x} {StudioScene.Shown.graphicData.drawSize.y}");

    [JSExport] internal static string Machines() => List(SkinCatalog.Machines.Where(l => !l.shared && l.values.Count > 0), l => Object(
        ("name", Text(l.defName)), ("machine", Text(l.Present.First().defName)), ("title", Text(l.Title)), ("group", Text(l.group.ToString())), ("picture", Text(l.Picture)), ("textures", List(l.textures, Text)), ("shaders", List(l.shaders, Text)),
        ("parts", List(l.parts, Text)), ("values", List(l.values, Text)),
        ("shared", List(SkinCatalog.Machines.Where(o => o.shared && o.Present.Any(l.Present.Contains)), o => Object(("name", Text(o.defName)), ("textures", List(o.textures, Text)), ("shaders", List(o.shaders, Text)))))));
    /// <summary>The files of a new pack, made by the mod as in the game, and a name for its folder.</summary>
    [JSExport] internal static string NewPack(string name, string author, string gameVersion)
    {
        const string made = "/new";
        try
        {
            PackMaker.Create(made, "", name, author, gameVersion, []);
            return Object(("folder", Text(PackMaker.Slug(name))), ("about", Text(File.ReadAllText(made + "/About/About.xml"))), ("def", Text(File.ReadAllText(made + "/Defs/Pack.xml"))));
        }
        finally { if (Directory.Exists(made)) Directory.Delete(made, true); }
    }
    /// <summary>The format of Machine.xml. The form of the page is made from it.</summary>
    [JSExport] internal static string Format() => Object(
        ("states", List(LayerProperties.States, Text)),
        ("values", List(LayerProperties.Values, v => Object(("name", Text(v.Name)), ("kind", Text(v.Kind.ToString())), ("with", Text(v.With)), ("help", Text(v.Help))))),
        ("properties", List(LayerProperties.All, p => Object(("name", Text(p.Name)), ("kinds", List(new[] { LayerKind.Picture, LayerKind.Text }.Where(k => (p.Kinds & k) != 0), k => Text(k.ToString().ToLowerInvariant()))),
            ("kind", Text(p.Kind.ToString())), ("standard", Text(p.Default)), ("help", Text(p.Help)), ("choices", List(p.Choices, Text)), ("parts", List(p.Parts, Text)), ("required", p.Required ? "true" : "false")))));

    private static string Object(params (string Name, string Value)[] fields) => "{" + string.Join(',', fields.Select(f => Text(f.Name) + ":" + f.Value)) + "}";
    private static string List<T>(IEnumerable<T> items, Func<T, string> text) => "[" + string.Join(',', items.Select(text)) + "]";
    private static string Text(string text)
    {
        var made = new StringBuilder("\"");
        foreach (char c in text) if (c is '"' or '\\') made.Append('\\').Append(c); else if (c < ' ') made.Append("\\u").Append(((int)c).ToString("x4")); else made.Append(c);
        return made.Append('"').ToString();
    }
}
