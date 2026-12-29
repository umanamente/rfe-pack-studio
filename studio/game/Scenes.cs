using System;

namespace Web;

internal static class Scenes
{
    internal static Scene Open(string name) => name == "studio" ? new StudioScene() : throw new ArgumentException(name);
}
