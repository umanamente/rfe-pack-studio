using System;
using System.Runtime.InteropServices;

/// <summary>The dialog of the Explorer with an address bar and a field for a pasted path. .NET Framework offers folders only as a tree.</summary>
public static class FolderDialog
{
    public static string Show(IntPtr owner, string title, string start)
    {
        var dialog = (IFileDialog)new FileOpenDialog();
        dialog.SetOptions(0x20 | 0x40 | 0x800); // folders, of the file system, that exist
        dialog.SetTitle(title);
        IShellItem folder;
        var item = typeof(IShellItem).GUID;
        if (!string.IsNullOrEmpty(start) && SHCreateItemFromParsingName(start, IntPtr.Zero, ref item, out folder) == 0) dialog.SetFolder(folder);
        if (dialog.Show(owner) != 0) return null;
        dialog.GetResult(out folder);
        string path;
        folder.GetDisplayName(0x80058000, out path);
        return path;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SHCreateItemFromParsingName(string path, IntPtr context, ref Guid type, out IShellItem item);

    [ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
    private class FileOpenDialog { }

    // The order of the methods is part of the interface. Those without parameters are not used.
    [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr owner);
        void SetFileTypes(); void SetFileTypeIndex(); void GetFileTypeIndex(); void Advise(); void Unadvise();
        void SetOptions(uint options);
        void GetOptions(); void SetDefaultFolder();
        void SetFolder(IShellItem folder);
        void GetFolder(); void GetCurrentSelection(); void SetFileName(); void GetFileName();
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
        void SetOkButtonLabel(); void SetFileNameLabel();
        void GetResult(out IShellItem item);
    }

    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellItem
    {
        void BindToHandler(); void GetParent();
        void GetDisplayName(uint form, [MarshalAs(UnmanagedType.LPWStr)] out string name);
    }
}
