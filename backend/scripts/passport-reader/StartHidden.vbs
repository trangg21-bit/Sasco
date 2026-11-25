Option Explicit
Dim paths, shell, folder
Set paths = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
folder = paths.GetParentFolderName(WScript.ScriptFullName)
shell.Run """" & paths.BuildPath(folder, "node.exe") & """ """ & paths.BuildPath(folder, "index.cjs") & """", 0, False
