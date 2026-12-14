using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;

class Shortlist {
    [STAThread]
    static void Main() {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        try {
            var settings = new ProcessStartInfo {
                FileName = Path.Combine(root, "runtime", "pythonw.exe"),
                WorkingDirectory = root,
                Arguments = "-I -B desktop\\app.py",
                UseShellExecute = false,
                CreateNoWindow = true
            };
            using (var server = Process.Start(settings)) {
                if (server.WaitForExit(2600) && server.ExitCode != 0)
                    throw new InvalidOperationException("Local service failed to start. See README.md for diagnostics.");
            }
        } catch (Exception ex) {
            MessageBox.Show("Extract the complete ZIP before starting Shortlist.\n" + ex.Message,
                            "Shortlist", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}