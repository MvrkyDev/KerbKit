from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED,ZipInfo
import json,shutil,sys,subprocess,os
r=Path(__file__).resolve().parent
os.chdir(r)
name='KerbKit'
bundle=Path('build')
bundle.mkdir(exist_ok=True)
runtime=Path(sys.argv[1]).resolve()
if subprocess.check_output([str(runtime),'--version'],text=True).strip()!='v26.15.1':raise SystemExit('Use the matching Node.js 26.15.1 Windows x64 runtime.')
if runtime.with_name('LICENSE').read_bytes()!=Path('RUNTIME-LICENSE.txt').read_bytes():raise SystemExit('Runtime licence mismatch.')
files=['index.html', 'app.js', 'style.css', 'LICENSE', 'RUNTIME-LICENSE.txt', 'mesh.mjs', 'worker.mjs']
with ZipFile(bundle/'files.zip','w') as z:
 for f in files:
  z.writestr(ZipInfo(f),Path(f).read_bytes(),compress_type=ZIP_DEFLATED)
config=dict(main='server.mjs',mainFormat='module',output='build/'+name+'.exe',useVfs=True,vfsArchive='build/files.zip',useCodeCache=False,useSnapshot=False,disableExperimentalSEAWarning=True,execArgvExtension='none')
(bundle/'sea.json').write_text(json.dumps(config),encoding='utf8')
subprocess.run([str(runtime),'--build-sea','build/sea.json'],check=True)

# Use the Windows resource API for Explorer's file properties and icon.
from ctypes import WinDLL, WinError, c_void_p, c_wchar_p, c_int, c_uint, c_ushort
from struct import pack
def align(b):
    return b + bytes(-len(b)%4)
def wide(s):
    return (s+'\0').encode('utf-16le')
def field(label,value=b'',children=(),text=True):
    item=align(bytes(6)+wide(label))+value
    for child in children:
        item=align(item)+child
    return pack('<HHH',len(item),len(value)//(2 if text else 1),int(text))+item[6:]
version=(1,1)
fixed=pack('<13I',0xfeef04bd,0x10000,*version,*version,63,2,0x40004,1,0,0,0)
props={'FileDescription':name,'FileVersion':'0.1.0.1','InternalName':name,'OriginalFilename':name+'.exe','ProductName':name,'ProductVersion':'0.1.0-beta.1','Comments':'Includes Node.js. Open Runtime licences in the app for notices.'}
strings=field('StringFileInfo',children=[field('040904B0',children=[field(k,wide(v)) for k,v in props.items()])])
var=field('VarFileInfo',children=[field('Translation',pack('<HH',1033,1200),text=False)])
info=field('VS_VERSION_INFO',fixed,[strings,var],False)
dll=WinDLL('kernel32',use_last_error=True)
begin=dll.BeginUpdateResourceW
begin.argtypes=[c_wchar_p,c_int]
begin.restype=c_void_p
update=dll.UpdateResourceW
update.argtypes=[c_void_p,c_void_p,c_void_p,c_ushort,c_void_p,c_uint]
finish=dll.EndUpdateResourceW
finish.argtypes=[c_void_p,c_int]
handle=begin(str((bundle/(name+'.exe')).resolve()),False)
if not handle:raise WinError()
def add(kind,id,data):
    if not update(handle,kind,id,1033,data,len(data)):raise WinError()
try:
    add(16,1,info)
    group=pack('<HHH',0,1,6)
    for id,size in enumerate([16,32,48,64,128,256],1):
        data=Path('icons',str(size)+'.png').read_bytes()
        add(3,id,data)
        group+=pack('<BBBBHHIH',size%256,size%256,0,0,1,32,len(data),id)
    add(14,1,group)
except:
    finish(handle,True)
    raise
if not finish(handle,False):raise WinError()
