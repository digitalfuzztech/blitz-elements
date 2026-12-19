using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Windows development only: kernel-enforced lifetime, not detached or signal-only cleanup.
public sealed class BlitzDevSession : IDisposable
{
    IntPtr job;
    readonly List<IntPtr> children = new List<IntPtr>();
    readonly List<int> ids = new List<int>();
    readonly Process parent;
    readonly List<Process> additionalOwners = new List<Process>();
    readonly Handler handler;
    volatile bool stopping;
    public string JobName { get; private set; }
    public int[] ProcessIds { get { return ids.ToArray(); } }
    public bool StopRequested { get { return stopping; } }
    public void WatchOwner(int processId)
    {
        if (processId == parent.Id) return;
        var owner = Process.GetProcessById(processId);
        var identity = owner.Handle;
        additionalOwners.Add(owner);
    }
    public BlitzDevSession(int parentId)
    {
        parent = Process.GetProcessById(parentId);
        var parentHandle = parent.Handle; // Preserve process identity against PID reuse.
        JobName = @"Local\BlitzElementsDev-" + Guid.NewGuid().ToString("N");
        job = CreateJobObject(IntPtr.Zero, JobName);
        if (job == IntPtr.Zero) throw new Win32Exception();
        try {
            var info = new ExtendedLimits(); info.Basic.LimitFlags = 0x2000; // KILL_ON_JOB_CLOSE
            int size = Marshal.SizeOf(typeof(ExtendedLimits));
            IntPtr buffer = Marshal.AllocHGlobal(size);
            try {
                Marshal.StructureToPtr(info, buffer, false);
                if (!SetInformationJobObject(job, 9, buffer, (uint)size)) throw new Win32Exception();
            } finally { Marshal.FreeHGlobal(buffer); }
            handler = OnConsoleEvent;
            if (!SetConsoleCtrlHandler(handler, true)) throw new Win32Exception();
        } catch { CloseHandle(job); job = IntPtr.Zero; parent.Dispose(); throw; }
    }
    bool OnConsoleEvent(uint kind)
    {
        if (kind != 0 && kind != 1 && kind != 2 && kind != 5 && kind != 6) return false;
        stopping = true;
        if (kind >= 2 && job != IntPtr.Zero) TerminateJobObject(job, 0);
        return true;
    }
    static string Quote(string text)
    {
        var result = new StringBuilder("\""); int slashes = 0;
        foreach (char c in text) {
            if (c == '\\') { slashes++; continue; }
            result.Append('\\', c == '"' ? slashes * 2 + 1 : slashes);
            result.Append(c); slashes = 0;
        }
        return result.Append('\\', slashes * 2).Append('"').ToString();
    }
    public void Start(string executable, string[] arguments, string directory)
    {
        if (stopping) throw new InvalidOperationException("Development session is stopping.");
        var command = new StringBuilder(Quote(executable));
        foreach (string argument in arguments) command.Append(' ').Append(Quote(argument));
        var startup = new StartupInfo(); startup.cb = Marshal.SizeOf(typeof(StartupInfo));
        ProcessInfo process;
        // CREATE_SUSPENDED closes the spawn/assignment race. Inherit console and environment.
        if (!CreateProcess(executable, command, IntPtr.Zero, IntPtr.Zero, false, 4,
            IntPtr.Zero, directory, ref startup, out process)) throw new Win32Exception();
        try {
            if (!AssignProcessToJobObject(job, process.process)) {
                int error = Marshal.GetLastWin32Error(); TerminateProcess(process.process, 1);
                throw new Win32Exception(error, "Cannot contain development child; refusing unmanaged startup.");
            }
            children.Add(process.process); ids.Add((int)process.pid); process.process = IntPtr.Zero;
            if (ResumeThread(process.thread) == UInt32.MaxValue) throw new Win32Exception();
        } finally {
            CloseHandle(process.thread);
            if (process.process != IntPtr.Zero) CloseHandle(process.process);
        }
    }
    public bool ChildrenRunning()
    {
        foreach (IntPtr child in children) { uint code; if (!GetExitCodeProcess(child, out code) || code != 259) return false; }
        return true;
    }
    public int Wait()
    {
        while (!stopping) {
            if (parent.HasExited) return 0;
            foreach (var owner in additionalOwners) if (owner.HasExited) return 0;
            if (!ChildrenRunning()) { Console.Error.WriteLine("A development child exited; stopping the entire application session."); return 1; }
            Thread.Sleep(100);
        }
        return 0;
    }
    public void Dispose()
    {
        if (job == IntPtr.Zero) return;
        stopping = true; TerminateJobObject(job, 0); CloseHandle(job); job = IntPtr.Zero;
        foreach (IntPtr child in children) { WaitForSingleObject(child, 5000); CloseHandle(child); }
        children.Clear(); SetConsoleCtrlHandler(handler, false); parent.Dispose();
        foreach (var owner in additionalOwners) owner.Dispose();
        additionalOwners.Clear();
    }
    public static void Stop(string name)
    {
        IntPtr handle = OpenJobObject(8, false, name);
        if (handle == IntPtr.Zero) throw new Win32Exception();
        try { if (!TerminateJobObject(handle, 0)) throw new Win32Exception(); }
        finally { CloseHandle(handle); }
    }
    delegate bool Handler(uint kind);
    [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
        public long PerProcessTime, PerJobTime; public uint LimitFlags;
        public UIntPtr MinWorkingSet, MaxWorkingSet; public uint ActiveProcessLimit;
        public UIntPtr Affinity; public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong A, B, C, D, E, F; }
    [StructLayout(LayoutKind.Sequential)] struct ExtendedLimits {
        public BasicLimits Basic; public IoCounters Io;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemory, PeakJobMemory;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct StartupInfo {
        public int cb; public string reserved, desktop, title;
        public int x, y, width, height, charsX, charsY, fill, flags;
        public short show, reservedSize; public IntPtr reservedPointer, stdin, stdout, stderr;
    }
    [StructLayout(LayoutKind.Sequential)] struct ProcessInfo { public IntPtr process, thread; public uint pid, tid; }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int type, IntPtr info, uint length);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr OpenJobObject(uint access, bool inherit, string name);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string directory, ref StartupInfo startup, out ProcessInfo info);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr process, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetConsoleCtrlHandler(Handler callback, bool add);
}
