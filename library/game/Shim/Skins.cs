// Stands in for the parts of the game that retexture packs use: the list of mods, texture memory and the shader compiler.
// Reading and checking a pack is the mod's own code. Its files lie in the memory of the page.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace Verse
{
    public enum ContentSource { Undefined, ModsFolder }
    public class ModMetaData { public ContentSource Source => ContentSource.ModsFolder; }
    public class ModContentPack
    {
        public string PackageIdPlayerFacing, Name, RootDir;
        public readonly ModMetaData ModMetaData = new();
    }
    public class ModSettings { public void Write() { } }
    public class Mod { public ModContentPack Content; public T GetSettings<T>() where T : ModSettings, new() => new(); }
    public static class LoadedModManager
    {
        private static readonly ProjectRimFactory.Common.ProjectRimFactory_ModComponent Own = new() { Content = new() { RootDir = "/mod" } };
        public static T GetMod<T>() where T : Mod => (T)(Mod)Own;
    }
    public static class LongEventHandler
    {
        public static void ExecuteWhenFinished(Action action) => action();
        public static void QueueLongEvent(Action action, string text, bool asynchronously, Action<Exception> failed) => action();
    }
    public class ShaderDef : Def { }
    public static class SkinGaps
    {
        public static int RemoveAll<K, V>(this Dictionary<K, V> items, Predicate<KeyValuePair<K, V>> match)
        {
            var gone = items.Where(i => match(i)).Select(i => i.Key).ToList();
            foreach (var key in gone) items.Remove(key);
            return gone.Count;
        }
    }
}

namespace ProjectRimFactory.Skins
{
    using ProjectRimFactory.Skins.Layout;
    using Verse;

    internal static class SkinTextures
    {
        private static readonly HashSet<string> Changed = new();
        private static int next;

        internal static bool Replaced(Texture2D texture) => Changed.Contains(texture.Path);
        internal static string Problem(Texture2D texture, string file) =>
            PngSize.Problem(file, Web.Sizes.Originals.TryGetValue(texture.Path, out var size) ? size : default);
        internal static void Replace(Texture2D texture, string file)
        {
            Changed.Add(texture.Path);
            Web.Bridge.Picture(texture.Path, 0, 0, File.ReadAllBytes(file));
        }
        internal static void Restore(Texture2D texture) { if (Changed.Remove(texture.Path)) Web.Bridge.Picture(texture.Path, 0, 0, []); }
        internal static Texture2D Preview(string file)
        {
            var (width, height) = PngSize.Of(file);
            if (width == 0) throw new InvalidDataException($"{Path.GetFileName(file)} is not a PNG file");
            return Make(width, height, File.ReadAllBytes(file), true);
        }
        private static readonly Dictionary<Texture, Texture> Trims = new();
        /// <summary>The part of a picture of goods that is not empty. The page cuts it out of the full picture.</summary>
        internal static Texture Trimmed(Texture item)
        {
            if (Trims.TryGetValue(item, out var known)) return known;
            // Machines must not measure a picture that is only trimmed, see "trimmed" in sources.json.
            var pixels = item.isReadable ? item.Pixels : new Texture("Trim/" + item.Path).Pixels;
            if (pixels.Length == 0) return Trims[item] = item; // not in the list
            const float size = 96;
            var alpha = Enumerable.Range(0, pixels.Length / 4).Select(i => pixels[i * 4 + 3]).ToArray();
            return Trims[item] = OpaqueArea.Of(alpha, (int)size, (int)size) is var (left, top, width, height)
                ? new Texture(FormattableString.Invariant($"{item.Path}@{left / size},{top / size},{width / size},{height / size}"), width, height) : item;
        }
        internal static Texture2D FromAlpha(byte[] alpha, int width, int height)
        {
            var pixels = new byte[alpha.Length * 4];
            Array.Fill(pixels, (byte)255);
            for (int i = 0; i < alpha.Length; i++) pixels[i * 4 + 3] = alpha[i];
            return Make(width, height, pixels, false);
        }
        internal static Texture2D Make(int width, int height, byte[] data, bool file)
        {
            var texture = new Texture2D("pack:" + next++, width, height);
            Web.Bridge.Picture(texture.Path, file ? 0 : width, file ? 0 : height, data);
            return texture;
        }
    }

    internal static class SkinShaders
    {
        private static readonly HashSet<string> Replaced = new();
        internal static string Problem(ShaderDef def, string file) => Web.Bridge.Program(def.defName, File.ReadAllText(file), false) is { Length: > 0 } text ? text : null;
        internal static bool Replace(ShaderDef def, string file) { Replaced.Add(def.defName); Web.Bridge.Program(def.defName, File.ReadAllText(file), true); return true; }
        internal static bool Restore(ShaderDef def)
        {
            if (!Replaced.Remove(def.defName)) return false;
            Web.Bridge.Program(def.defName, "", true);
            return true;
        }
        internal static void Reload() { }
    }
}

namespace ProjectRimFactory.AutoMachineTool
{
    public partial class Building_AutoMachineTool
    {
        /// <summary>How much of the job is done. The machine itself never asks, its shader counts.</summary>
        internal float JobShare => State == WorkingState.Working && TotalWorkAmount > 0 ? Math.Clamp(ElapsedWorkTicks * WorkAmountPerTick / TotalWorkAmount, 0, 1) : 0;
    }
}
