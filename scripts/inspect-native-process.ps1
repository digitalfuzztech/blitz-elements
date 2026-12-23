param([int]$ProcessId)
$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$statePath=Join-Path $env:LOCALAPPDATA 'BlitzElements/native/session.json'
$state=Get-Content -LiteralPath $statePath -Raw|ConvertFrom-Json
if($state.projectRoot -ne $project){throw 'Development process ownership mismatch.'}
$process=Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId"
if(!$process -or $process.Name -ne 'node.exe' -or $process.CommandLine -notlike '*scripts/dev-server.mjs*' -or $process.ParentProcessId -ne $state.ownerPid){throw 'Only this project supervised native development process may be inspected.'}
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class BlitzEnvironmentInspection {
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,int pid);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool ReadProcessMemory(IntPtr handle,IntPtr address,byte[] buffer,IntPtr size,out IntPtr count);
 [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr handle,int info,IntPtr[] data,int length,out int returned);
 static Dictionary<string,string> Read(int pid) {
  if(IntPtr.Size!=8)throw new Exception("64-bit local inspection required.");
  var handle=OpenProcess(0x410,false,pid);if(handle==IntPtr.Zero)throw new Exception("Process inspection unavailable.");
  byte[] buffer=null;
  try {
   var basic=new IntPtr[6];int length;
   if(NtQueryInformationProcess(handle,0,basic,48,out length)!=0)throw new Exception("Process metadata unavailable.");
   Func<IntPtr,IntPtr> pointer=address=>{var value=new byte[8];IntPtr count;if(!ReadProcessMemory(handle,address,value,(IntPtr)8,out count)||count.ToInt64()!=8)throw new Exception("Process metadata unavailable.");return (IntPtr)BitConverter.ToInt64(value,0);};
   var parameters=pointer(IntPtr.Add(basic[1],0x20));
   var environment=pointer(IntPtr.Add(parameters,0x80));
   buffer=new byte[262144];IntPtr bytes;ReadProcessMemory(handle,environment,buffer,(IntPtr)buffer.Length,out bytes);
   if(bytes.ToInt64()<4)throw new Exception("Process environment unavailable.");
   int size=(int)bytes.ToInt64();int end=-1;for(int i=0;i+3<size;i+=2)if(buffer[i]==0&&buffer[i+1]==0&&buffer[i+2]==0&&buffer[i+3]==0){end=i;break;}
   if(end<0)throw new Exception("Bounded environment inspection incomplete.");
   var result=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
   foreach(var entry in Encoding.Unicode.GetString(buffer,0,end).Split('\0')){int split=entry.IndexOf('=');if(split>0)result[entry.Substring(0,split)]=entry.Substring(split+1);}
   return result;
  } finally {if(buffer!=null)Array.Clear(buffer,0,buffer.Length);CloseHandle(handle);}
 }
 public static Dictionary<string,string> Sanitized(int pid){
  var source=Read(pid);var result=new Dictionary<string,string>();
  foreach(var key in new[]{"APP_ENV","APP_URL","DB_HOST","DB_PORT","DB_NAME","DB_DATABASE","MAIL_TRANSPORT","MAIL_HOST","MAIL_PORT","MAIL_ENCRYPTION","BLITZ_NATIVE_ENV_FILE","BLITZ_TEST_CONFIG_FILE","BLITZ_PHASE3_TEST_AUTHORIZED","BLITZ_PHASE3_MOCK_ENABLED","BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED"})if(source.ContainsKey(key))result[key]=source[key];
  foreach(var key in new[]{"MAIL_PASSWORD","MFA_ENCRYPTION_KEY"})result[key+"_PRESENT"]=source.ContainsKey(key)&&!String.IsNullOrEmpty(source[key])?"true":"false";
  return result;
 }
 public static bool MfaKeyMatches(int pid,string expected){var source=Read(pid);return source.ContainsKey("MFA_ENCRYPTION_KEY")&&source["MFA_ENCRYPTION_KEY"]==expected;}
}
'@
$profiles=@{}
foreach($relative in @('native/owner.json','phase3/development.json','phase3/smtp-manual.json')){
 $file=Join-Path (Join-Path $env:LOCALAPPDATA 'BlitzElements') $relative
 $profile=Get-Content -LiteralPath $file -Raw|ConvertFrom-Json
 $profiles[$relative]=[BlitzEnvironmentInspection]::MfaKeyMatches($ProcessId,$profile.MFA_ENCRYPTION_KEY)
}
[pscustomobject]@{pid=$ProcessId;projectVerified=$true;effective=[BlitzEnvironmentInspection]::Sanitized($ProcessId);mfaKeyMatchesProfile=$profiles}|ConvertTo-Json -Depth 5
