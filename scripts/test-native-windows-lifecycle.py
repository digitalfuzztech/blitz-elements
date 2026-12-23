"""Real ConPTY acceptance: npm run dev, Ctrl+C, terminal close and forced owners.
Only the job/console created by this test is stopped. No visible windows/daemons.
"""
import ctypes as c
from ctypes import wintypes as w
import os, sys, time, json, socket, threading, subprocess, urllib.request, urllib.error
from pathlib import Path

assert os.name == 'nt'
k = c.WinDLL('kernel32', use_last_error=True)
HANDLE=w.HANDLE
class COORD(c.Structure): _fields_=[('X',c.c_short),('Y',c.c_short)]
class SI(c.Structure):
    _fields_=[('cb',w.DWORD),('reserved',w.LPWSTR),('desktop',w.LPWSTR),('title',w.LPWSTR),('x',w.DWORD),('y',w.DWORD),('width',w.DWORD),('height',w.DWORD),('cx',w.DWORD),('cy',w.DWORD),('fill',w.DWORD),('flags',w.DWORD),('show',w.WORD),('reservedSize',w.WORD),('reservedPtr',c.c_void_p),('stdin',HANDLE),('stdout',HANDLE),('stderr',HANDLE)]
class SIX(c.Structure): _fields_=[('startup',SI),('attributes',c.c_void_p)]
class PI(c.Structure): _fields_=[('process',HANDLE),('thread',HANDLE),('pid',w.DWORD),('tid',w.DWORD)]
k.CreatePipe.argtypes=[c.POINTER(HANDLE),c.POINTER(HANDLE),c.c_void_p,w.DWORD]
k.CreatePseudoConsole.argtypes=[COORD,HANDLE,HANDLE,w.DWORD,c.POINTER(HANDLE)]
k.ClosePseudoConsole.argtypes=[HANDLE]
k.InitializeProcThreadAttributeList.argtypes=[c.c_void_p,w.DWORD,w.DWORD,c.POINTER(c.c_size_t)]
k.UpdateProcThreadAttribute.argtypes=[c.c_void_p,w.DWORD,c.c_size_t,c.c_void_p,c.c_size_t,c.c_void_p,c.c_void_p]
k.DeleteProcThreadAttributeList.argtypes=[c.c_void_p]
k.CreateProcessW.argtypes=[w.LPCWSTR,w.LPWSTR,c.c_void_p,c.c_void_p,w.BOOL,w.DWORD,c.c_void_p,w.LPCWSTR,c.POINTER(SIX),c.POINTER(PI)]
k.CloseHandle.argtypes=[HANDLE]
k.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];k.OpenProcess.restype=HANDLE
k.WaitForSingleObject.argtypes=[HANDLE,w.DWORD]
k.TerminateProcess.argtypes=[HANDLE,w.UINT]
k.ReadFile.argtypes=[HANDLE,c.c_void_p,w.DWORD,c.POINTER(w.DWORD),c.c_void_p]
k.WriteFile.argtypes=[HANDLE,c.c_void_p,w.DWORD,c.POINTER(w.DWORD),c.c_void_p]
k.OpenJobObjectW.argtypes=[w.DWORD,w.BOOL,w.LPCWSTR];k.OpenJobObjectW.restype=HANDLE
k.QueryInformationJobObject.argtypes=[HANDLE,c.c_int,c.c_void_p,w.DWORD,c.c_void_p]
k.TerminateJobObject.argtypes=[HANDLE,w.UINT]

def port():
    try:
        with socket.create_connection(('127.0.0.1',3001),timeout=.2):return True
    except OSError:return False
def alive(pid):
    handle=k.OpenProcess(0x100000,False,pid)
    if not handle:return False
    try:return k.WaitForSingleObject(handle,0)==258
    finally:k.CloseHandle(handle)
def terminate(pid):
    handle=k.OpenProcess(1,False,pid)
    assert handle and k.TerminateProcess(handle,99)
    k.CloseHandle(handle)
def job_pids(name):
    handle=k.OpenJobObjectW(4,False,name);assert handle
    try:
        data=c.create_string_buffer(65536);assert k.QueryInformationJobObject(handle,3,data,len(data),None)
        count=c.cast(data,c.POINTER(w.DWORD))[1]
        return [int(v) for v in (c.c_size_t*count).from_buffer(data,8)]
    finally:k.CloseHandle(handle)

state_path=Path(os.environ['LOCALAPPDATA'])/'BlitzElements/native/session.json'
report=[]
owner_smoke='--owner-smoke' in sys.argv
consolidated_smoke='--consolidated-smoke' in sys.argv
if consolidated_smoke: owner_smoke=True
phase3_smoke='--phase3-profile-smoke' in sys.argv
if phase3_smoke:
    profile=Path(os.environ['BLITZ_NATIVE_ENV_FILE']).resolve()
    expected=(Path(os.environ['LOCALAPPDATA'])/'BlitzElements/phase3/development.json').resolve()
    assert profile==expected and not os.environ.get('BLITZ_TEST_CONFIG_FILE')
    private=json.loads(profile.read_text(encoding='utf-8'))
    assert private['DB_NAME']=='blitz_phase3_test' and private['APP_ENV']=='test' and private['APP_URL']=='http://localhost:3001'
if not owner_smoke and not phase3_smoke:
    assert os.environ.get('BLITZ_MIGRATION_TEST_AUTHORIZED')=='1' and os.environ.get('BLITZ_TEST_CONFIG_FILE')
    os.environ['APP_ENV']='test'
if not owner_smoke or phase3_smoke:
    os.environ['BLITZ_DEV_ISOLATED_AUTHORIZED']='1'
modes=['ctrl-c','ctrl-c','ctrl-c','terminal-close','kill-supervisor','kill-npm-owner'] if consolidated_smoke or not (owner_smoke or phase3_smoke) or (phase3_smoke and '--full-lifecycle' in sys.argv) else ['ctrl-c']
for mode in modes:
    assert not port(),'Port 3001 is occupied; refusing to interfere.'
    reader,writer,outreader,outwriter=HANDLE(),HANDLE(),HANDLE(),HANDLE()
    assert k.CreatePipe(c.byref(reader),c.byref(writer),None,0)
    assert k.CreatePipe(c.byref(outreader),c.byref(outwriter),None,0)
    console=HANDLE();assert k.CreatePseudoConsole(COORD(140,40),reader,outwriter,0,c.byref(console))==0
    k.CloseHandle(reader);k.CloseHandle(outwriter)
    size=c.c_size_t();k.InitializeProcThreadAttributeList(None,1,0,c.byref(size))
    attributes=c.create_string_buffer(size.value);assert k.InitializeProcThreadAttributeList(attributes,1,0,c.byref(size))
    assert k.UpdateProcThreadAttribute(attributes,0,0x20016,console,c.sizeof(HANDLE),None,None)
    startup=SIX();startup.startup.cb=c.sizeof(SIX);startup.attributes=c.cast(attributes,c.c_void_p)
    process=PI();command=c.create_unicode_buffer('cmd.exe /d /s /c "npm run dev"')
    assert k.CreateProcessW(None,command,None,None,False,0x80000,None,str(Path.cwd()),c.byref(startup),c.byref(process))
    k.CloseHandle(process.thread);k.DeleteProcThreadAttributeList(attributes)
    output=[]
    def drain(handle):
        buffer=c.create_string_buffer(8192);count=w.DWORD()
        while k.ReadFile(handle,buffer,len(buffer),c.byref(count),None) and count.value:
            output.append(buffer.raw[:count.value])
    threading.Thread(target=drain,args=(outreader,),daemon=True).start()
    state=None;owned=[];closed=False
    try:
        deadline=time.monotonic()+75
        while time.monotonic()<deadline:
            if state_path.exists():
                try:
                    candidate=json.loads(state_path.read_text(encoding='utf-8-sig'))
                    if candidate['projectRoot'].lower()==str(Path.cwd()).lower() and process.pid in [v['pid'] for v in candidate.get('watchedOwners',[])]:state=candidate
                except (ValueError,OSError):pass
            if state and port():
                try:
                    request=urllib.request.Request('http://127.0.0.1:3001/api/v1/auth/session',headers={'Host':'localhost:3001'})
                    with urllib.request.urlopen(request,timeout=10) as response:
                        assert 'application/json' in response.headers['Content-Type']
                        payload=json.load(response);assert payload['stage']=='anonymous' and len(payload['csrfToken'])==64
                    break
                except urllib.error.HTTPError as error:raise RuntimeError('Native session returned HTTP '+str(error.code)) from None
                except OSError:pass
            time.sleep(.2)
        else:raise RuntimeError('Native npm workflow did not become ready.')
        if owner_smoke or phase3_smoke:
            login=urllib.request.Request('http://127.0.0.1:3001/login',headers={'Host':'localhost:3001'})
            with urllib.request.urlopen(login,timeout=20) as response:
                assert response.status==200 and b'Welcome back' in response.read()
            for endpoint,status in [('/api/v1/administration/bootstrap',401),('/api/v1/products/task-manager/businesses/1/tasks',503)]:
                request=urllib.request.Request('http://127.0.0.1:3001'+endpoint,headers={'Host':'localhost:3001'})
                try:
                    urllib.request.urlopen(request,timeout=10)
                    raise AssertionError('Protected or unfinished route unexpectedly succeeded.')
                except urllib.error.HTTPError as error:assert error.code==status
            pdf=urllib.request.Request('http://127.0.0.1:3001/downloads/Blitz-Elements-Company-Portfolio.pdf',headers={'Host':'localhost:3001'})
            with urllib.request.urlopen(pdf,timeout=20) as response:assert response.status==200 and response.read(5)==b'%PDF-'
        if phase3_smoke or consolidated_smoke:
            request=urllib.request.Request('http://127.0.0.1:3001/api/v1/phase3/plans',headers={'Host':'localhost:3001'})
            with urllib.request.urlopen(request,timeout=10) as response:
                payload=json.load(response);assert response.status==200 and payload['mock'] and len(payload['plans'])>=(1 if consolidated_smoke else 2)
        owned=job_pids(state['jobName']);assert owned and all(alive(pid) for pid in owned)
        if phase3_smoke or consolidated_smoke:
            if phase3_smoke:
                probe=subprocess.check_output(['node','--import','tsx','scripts/test-native-worker-probe.ts'],text=True,creationflags=0x08000000,timeout=30)
                assert 'foreground worker delivered its private capture probe' in probe
            worker_query="Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*scripts/phase3-mail-worker.ts*' } | Select-Object -ExpandProperty ProcessId"
            worker_output=subprocess.check_output(['powershell.exe','-NoProfile','-Command',worker_query],text=True,creationflags=0x08000000)
            workers=[int(value) for value in worker_output.split() if value.isdigit()]
            owned=job_pids(state['jobName'])
            assert any(pid in owned for pid in workers),'Phase 3 mail worker is missing from the owned Windows Job Object.'
        if consolidated_smoke and not report and '--skip-recovery-probe' not in sys.argv:
            # Exercise actual browser routes and request one legitimate recovery;
            # no password, MFA code or reset token is returned in evidence.
            subprocess.check_call(['node','--import','tsx','scripts/verify-consolidated-runtime.ts'],creationflags=0x08000000,timeout=100)
        if owner_smoke and not report and '--capture-evidence' in sys.argv:
            subprocess.check_call(['node','--import','tsx','scripts/verify-consolidated-runtime.ts','--capture-only'],creationflags=0x08000000,timeout=100)
        started=time.monotonic()
        if mode=='ctrl-c':
            count=w.DWORD();assert k.WriteFile(writer,c.c_char_p(b'\x03'),1,c.byref(count),None)
            time.sleep(.5)
            k.WriteFile(writer,c.c_char_p(b'y\r'),2,c.byref(count),None)
        elif mode=='terminal-close':k.ClosePseudoConsole(console);closed=True
        elif mode=='kill-supervisor':terminate(state['ownerPid'])
        else:terminate(process.pid)
        deadline=time.monotonic()+25
        while time.monotonic()<deadline:
            if not port() and not any(alive(pid) for pid in owned):break
            time.sleep(.1)
        else:raise RuntimeError('Owned application processes/listener survived shutdown.')
        report.append({'mode':mode,'scope':'phase3 private profile' if phase3_smoke else 'owner anonymous smoke' if owner_smoke else 'isolated database','ownedProcessesStopped':len(owned),'listenerReleased':True,'seconds':round(time.monotonic()-started,2)})
        print(json.dumps(report[-1]),flush=True)
    finally:
        if state:
            handle=k.OpenJobObjectW(8,False,state['jobName'])
            if handle:k.TerminateJobObject(handle,1);k.CloseHandle(handle)
        if not closed:k.ClosePseudoConsole(console)
        if alive(process.pid):terminate(process.pid)
        k.CloseHandle(process.process);k.CloseHandle(writer);k.CloseHandle(outreader)
    assert not port() and not any(alive(pid) for pid in owned)
private=Path(os.environ['LOCALAPPDATA'])/'BlitzElements/native'
(private/('consolidated-lifecycle.json' if consolidated_smoke else 'phase3-profile-lifecycle.json' if phase3_smoke else 'owner-smoke-lifecycle.json' if owner_smoke else 'lifecycle-verification.json')).write_text(json.dumps(report,indent=2))
if consolidated_smoke:
    (private.parent/'consolidation/lifecycle-six-cycles.json').write_text(json.dumps(report,indent=2))
print('PASS: all owned consoles/jobs stopped; MariaDB was not controlled or stopped.')
