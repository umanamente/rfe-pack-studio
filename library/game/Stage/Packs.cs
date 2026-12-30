using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices.JavaScript;
using ProjectRimFactory.Skins;
using Verse;

namespace Web;

/// <summary>Retexture packs in the memory of the page. The mod itself reads, checks and draws them.</summary>
public static partial class Packs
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

    /// <summary>Shows the pack from the page's memory on every machine. Without a name the look of the mod comes back. Returns the messages of the mod.</summary>
    [JSExport] internal static string Open(string name)
    {
        Heard.Clear();
        Log.Heard = Heard.Add;
        // The same pack is read again. Another one takes its place at once, so that the look of the mod does not flash up between them.
        if (name == "" || SkinManager.Choice(SkinManager.Default) == name) SkinManager.Choose(SkinManager.Default, null);
        SkinManager.Packs.Clear();
        if (name == "") return Messages();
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
    /// <summary>The pictures and shaders of every machine that a pack can change, one machine in a line: name|pictures|shaders.</summary>
    [JSExport] internal static string Machines() =>
        string.Join('\n', SkinCatalog.Machines.Select(l => $"{l.defName}|{string.Join(',', l.textures)}|{string.Join(',', l.shaders)}"));
    private static string Messages() => string.Join('\n', Heard.Distinct());
}
