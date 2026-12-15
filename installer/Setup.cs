using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("GLB Viewer Setup")]
[assembly: AssemblyProduct("GLB Viewer")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

internal static class Setup
{
    private const string Product = "GLB Viewer";
    private const string Version = "0.1.0";

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(
        IntPtr window, uint message, UIntPtr wParam, string lParam,
        uint flags, uint timeout, out UIntPtr result);

    [STAThread]
    private static int Main()
    {
        Application.EnableVisualStyles();
        if (!Environment.Is64BitOperatingSystem)
        {
            MessageBox.Show("This installer requires 64-bit Windows.", Product, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
        if (MessageBox.Show(
            "Install GLB Viewer for your Windows user account?\n\nThe installer will make glb-viewer available in new terminals.",
            Product, MessageBoxButtons.OKCancel, MessageBoxIcon.Information) != DialogResult.OK)
        {
            return 0;
        }

        try
        {
            using (var mutex = new Mutex(false, @"Local\GlbViewerSetup"))
            {
                if (!mutex.WaitOne(0))
                    throw new InvalidOperationException("Another GLB Viewer installer is already running.");
                try { Install(); }
                finally { mutex.ReleaseMutex(); }
            }
            MessageBox.Show(
                "GLB Viewer is installed. Fully close and reopen your terminal, then type glb-viewer.",
                Product, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "GLB Viewer setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static void Install()
    {
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrWhiteSpace(local))
            throw new InvalidOperationException("Windows did not return a local application folder.");

        var root = Path.GetFullPath(Path.Combine(local, "Programs", Product));
        Directory.CreateDirectory(root);
        var versionName = "app-" + Version;
        var version = Path.Combine(root, versionName);
        var stage = Path.Combine(root, ".install-" + Guid.NewGuid().ToString("N"));

        if (!Directory.Exists(version))
        {
            Directory.CreateDirectory(stage);
            try
            {
                using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("viewer-package.zip"))
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    var boundary = Path.GetFullPath(stage) + Path.DirectorySeparatorChar;
                    foreach (var entry in archive.Entries)
                    {
                        var target = Path.GetFullPath(Path.Combine(stage, entry.FullName));
                        if (!target.StartsWith(boundary, StringComparison.OrdinalIgnoreCase))
                            throw new InvalidDataException("The package contains an invalid file path.");
                        if (string.IsNullOrEmpty(entry.Name))
                            Directory.CreateDirectory(target);
                        else
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(target));
                            entry.ExtractToFile(target);
                        }
                    }
                }
                VerifyFiles(stage);
                Directory.Move(stage, version);
            }
            finally
            {
                if (Directory.Exists(stage)) Directory.Delete(stage, true);
            }
        }

        VerifyFiles(version);
        WriteLauncher(root, "glb-viewer.cmd",
            "@echo off\r\n\"%~dp0" + versionName + "\\node.exe\" \"%~dp0" + versionName + "\\launch-glb-viewer.cjs\"\r\nexit /b %errorlevel%\r\n");
        WriteLauncher(root, "glb.cmd",
            "@echo off\r\nif /i \"%~1\"==\"viewer\" goto viewer\r\necho Usage: glb viewer\r\nexit /b 1\r\n:viewer\r\ncall \"%~dp0glb-viewer.cmd\"\r\nexit /b %errorlevel%\r\n");
        WriteLauncher(root, "zlb.cmd",
            "@echo off\r\ncall \"%~dp0glb.cmd\" %1\r\nexit /b %errorlevel%\r\n");
        AddUserPath(root);
    }

    private static void VerifyFiles(string directory)
    {
        foreach (var name in new[] { "node.exe", "launch-glb-viewer.cjs", "site\\index.html", "site\\viewer.js" })
            if (!File.Exists(Path.Combine(directory, name)))
                throw new InvalidDataException("The GLB Viewer package is incomplete: " + name);
    }

    private static void WriteLauncher(string root, string file, string body)
    {
        var destination = Path.Combine(root, file);
        var temporary = destination + "." + Guid.NewGuid().ToString("N");
        try
        {
            File.WriteAllText(temporary, body, Encoding.ASCII);
            if (File.Exists(destination)) File.Replace(temporary, destination, null);
            else File.Move(temporary, destination);
        }
        finally
        {
            if (File.Exists(temporary)) File.Delete(temporary);
        }
    }

    private static void AddUserPath(string root)
    {
        using (var environment = Registry.CurrentUser.CreateSubKey("Environment"))
        {
            var previous = environment.GetValue("Path", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
            var entries = (previous ?? "").Split(';');
            foreach (var entry in entries)
                if (string.Equals(entry.Trim().Trim('"').TrimEnd('\\'), root, StringComparison.OrdinalIgnoreCase))
                    return;
            var updated = string.IsNullOrEmpty(previous) ? root : root + ";" + previous;
            var kind = previous == null ? RegistryValueKind.ExpandString : environment.GetValueKind("Path");
            environment.SetValue("Path", updated, kind);
        }
        UIntPtr ignored;
        SendMessageTimeout(new IntPtr(0xffff), 0x001a, UIntPtr.Zero, "Environment", 2, 2000, out ignored);
    }
}
