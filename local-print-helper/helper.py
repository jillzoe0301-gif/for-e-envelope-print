#!/usr/bin/env python3
"""FOR-e local envelope printing service. Runs only on loopback; no external services."""
from __future__ import annotations
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 17831
LOCAL = f"http://127.0.0.1:{PORT}"
SITE = "https://for-e-envelope-print.vercel.app"
VERSION = "1.0.0"
SIZES = {"small": (246, 120), "medium": (237, 172), "large": (359, 248)}
NAMES = {"small": "小信封", "medium": "中信封", "large": "大信封"}
MAX_BODY = 8 * 1024 * 1024
ROOT = Path(__file__).resolve().parent
CONFIG_DIR = Path.home() / ".for-e-print-helper"
CONFIG_PATH = CONFIG_DIR / "config.json"
LOCK = threading.RLock()
JOB_LOCK = threading.Lock()
JOBS = {}
SUPPORTED = sys.platform == "win32" or sys.platform == "darwin"

class PublicError(Exception):
    def __init__(self, message, status=400):
        self.message, self.status = message, status
        super().__init__(message)

def load_config():
    with LOCK:
        if CONFIG_PATH.exists():
            try:
                d = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
                if isinstance(d.get("token"), str) and len(d["token"]) >= 32 and isinstance(d.get("profiles"), dict):
                    return d
            except (OSError, ValueError, AttributeError):
                pass
        d = {"token": secrets.token_urlsafe(32), "profiles": {}}
        save_config(d)
        return d

def save_config(d):
    with LOCK:
        CONFIG_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd, temp = tempfile.mkstemp(dir=CONFIG_DIR, prefix=".config-")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False, indent=2)
            os.replace(temp, CONFIG_PATH)
            try: CONFIG_PATH.chmod(0o600)
            except OSError: pass
        finally:
            if os.path.exists(temp): os.unlink(temp)

def run(args, *, timeout=45, env=None):
    try:
        p = subprocess.run(args, env=env, stdin=subprocess.DEVNULL, capture_output=True,
                           timeout=timeout, check=False,
                           creationflags=(subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0))
    except (OSError, subprocess.TimeoutExpired) as e:
        raise PublicError("印表機服務無法回應，請確認驅動程式及連線。", 503) from e
    out = p.stdout.decode("utf-8-sig", "replace")
    if p.returncode:
        # Print diagnostics locally; never persist print data or return raw diagnostics to the website.
        print(f"Printer command failed ({p.returncode}): {p.stderr.decode('utf-8-sig','replace')[:1000]}", file=sys.stderr)
        raise PublicError("印表機或紙張／紙匣設定無法使用。請檢查本機設定及列印佇列，再決定是否重印。", 502)
    return out

def windows(op, data=None, *, timeout=45):
    script = (ROOT / "printer_windows.ps1").read_text(encoding="utf-8")
    encoded = base64.b64encode(script.encode("utf-16le")).decode("ascii")
    exe = shutil.which("powershell.exe")
    if not exe: raise PublicError("找不到 Windows PowerShell 5.1。", 503)
    with tempfile.TemporaryDirectory(prefix="fore-config-") as td:
        payload = Path(td) / "data.json"
        payload.write_text(json.dumps(data or {}, ensure_ascii=False), encoding="utf-8")
        env = os.environ.copy()
        env.update(FORE_PRINT_OP=op, FORE_PRINT_DATA=str(payload))
        text = run([exe, "-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], timeout=timeout, env=env)
        try: return json.loads(text.strip())
        except ValueError as e: raise PublicError("印表機驅動程式回傳格式無法讀取。", 502) from e

def mac_command(name):
    p = shutil.which(name)
    if not p: raise PublicError(f"找不到 {name}，請先在系統設定中安裝印表機。", 503)
    return p

def list_printers():
    if sys.platform == "win32":
        r = windows("list")
        n = r.get("printers", [])
        if isinstance(n, str): n = [n]
        return {"printers": n, "default": r.get("default","")}
    if sys.platform == "darwin":
        output = run([mac_command("lpstat"), "-p", "-d"], env={**os.environ, "LC_ALL":"C"})
        names = re.findall(r"^printer\s+(\S+)\s", output, re.M)
        default = re.search(r"^system default destination:\s*(\S+)", output, re.M)
        return {"printers": list(dict.fromkeys(names)), "default": default.group(1) if default else ""}
    return {"printers": [], "default": "", "unsupported": True}

def mac_caps(printer):
    output = run([mac_command("lpoptions"), "-p", printer, "-l"], env={**os.environ,"LC_ALL":"C"})
    papers, trays = [], []
    for line in output.splitlines():
        if ":" not in line: continue
        name, values = line.split(":",1)
        key = name.split("/",1)[0]
        if key not in ("PageSize","media","InputSlot","media-source"): continue
        choices = [{"value": key+"="+x.lstrip("*"), "name": x.lstrip("*")} for x in values.split() if x.lstrip("*")]
        if key in ("PageSize","media"): papers.extend(choices)
        else: trays.extend(choices)
    return {"papers":papers, "trays":trays}

def caps(printer):
    if not isinstance(printer,str) or printer not in list_printers()["printers"]:
        raise PublicError("請選擇本機已安裝的印表機。")
    if sys.platform == "win32": return windows("capabilities",{"printer":printer})
    if sys.platform == "darwin": return mac_caps(printer)
    raise PublicError("此作業系統尚不支援直接列印。",503)

def validate_profile(size, p):
    if size not in SIZES or not isinstance(p,dict): raise PublicError("信封尺寸不正確。")
    printer, paper, tray = p.get("printer"), p.get("paper"), p.get("tray","")
    if not all(isinstance(x,str) for x in (printer,paper,tray)): raise PublicError("設定格式不正確。")
    c = caps(printer)
    paper_item = next((x for x in c.get("papers",[]) if x.get("value")==paper),None)
    if paper != "custom" and paper_item is None: raise PublicError("找不到所選紙張尺寸。")
    if tray and not any(x.get("value")==tray for x in c.get("trays",[])): raise PublicError("找不到所選紙匣。")
    if paper_item and "width" in paper_item:
        w,h = SIZES[size]; pw,ph = paper_item["width"],paper_item["height"]
        if not ((abs(w-pw)<=3 and abs(h-ph)<=3) or (abs(w-ph)<=3 and abs(h-pw)<=3)):
            raise PublicError("所選紙張的實體尺寸與信封不符，請選正確尺寸或自訂尺寸。")
    return {"printer":printer,"paper":paper,"tray":tray}

def jpeg_size(b):
    # Read JPEG SOF dimensions without loading or invoking an image decoder.
    if len(b)<4 or b[:2]!=b"\xff\xd8" or b[-2:]!=b"\xff\xd9": raise ValueError("not JPEG")
    i=2
    while i<len(b):
        if b[i]!=255: raise ValueError("marker")
        while i<len(b) and b[i]==255: i+=1
        if i>=len(b): break
        marker=b[i]; i+=1
        if marker in (0xD8,0xD9,0x01) or 0xD0<=marker<=0xD7: continue
        if i+2>len(b): break
        length=int.from_bytes(b[i:i+2],"big")
        if length<2 or i+length>len(b): raise ValueError("segment")
        if marker in (0xC0,0xC1,0xC2):
            if length<8: raise ValueError("frame")
            height,width=struct.unpack(">HH",b[i+3:i+7])
            if b[i+2]!=8 or b[i+7]!=3: raise ValueError("format")
            return width,height
        if marker==0xDA: break
        i+=length
    raise ValueError("missing dimensions")

def decode_pages(raw,size):
    if not isinstance(raw,list) or not 1<=len(raw)<=3: raise PublicError("每次僅支援 1 至 3 張信封。")
    w,h=SIZES[size]
    if len(raw)>1 and size!="large": raise PublicError("三處通報必須使用大信封。")
    pages=[]
    for s in raw:
        if not isinstance(s,str) or len(s)>3_000_000: raise PublicError("列印影像超出限制。",413)
        try:
            b=base64.b64decode(s,validate=True)
            px,py=jpeg_size(b)
            if abs(px-round(w*300/25.4))>2 or abs(py-round(h*300/25.4))>2: raise ValueError("dimensions")
        except (ValueError,TypeError) as e: raise PublicError("列印影像格式或尺寸不正確。") from e
        pages.append((b,px,py))
    return pages

def pdf_document(pages,width,height):
    """PDF with JPEG XObjects; page MediaBox is the exact physical envelope size."""
    w=width*72/25.4; h=height*72/25.4
    objects=[b"<< /Type /Catalog /Pages 2 0 R >>", b""]
    kids=[]
    for data,px,py in pages:
        page_id=len(objects)+1; image_id=page_id+1; content_id=page_id+2
        kids.append(f"{page_id} 0 R")
        objects.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w:.5f} {h:.5f}] /Resources << /XObject << /Im0 {image_id} 0 R >> >> /Contents {content_id} 0 R >>".encode())
        objects.append(f"<< /Type /XObject /Subtype /Image /Width {px} /Height {py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(data)} >>\nstream\n".encode()+data+b"\nendstream")
        stream=f"q {w:.5f} 0 0 {h:.5f} 0 0 cm /Im0 Do Q\n".encode()
        objects.append(f"<< /Length {len(stream)} >>\nstream\n".encode()+stream+b"endstream")
    objects[1]=f"<< /Type /Pages /Count {len(kids)} /Kids [{' '.join(kids)}] >>".encode()
    result=bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"); offsets=[0]
    for i,x in enumerate(objects,1):
        offsets.append(len(result)); result.extend(f"{i} 0 obj\n".encode()+x+b"\nendobj\n")
    xref=len(result);result.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:result.extend(f"{offset:010d} 00000 n \n".encode())
    result.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(result)

def submit(size,profile,pages):
    p=validate_profile(size,profile); w,h=SIZES[size]
    with tempfile.TemporaryDirectory(prefix="fore-print-") as td:
        root=Path(td)
        if sys.platform=="win32":
            files=[]
            for i,(data,_,_) in enumerate(pages):
                file=root/f"page-{i+1}.jpg";file.write_bytes(data);files.append(str(file))
            return windows("print",{**p,"widthMm":w,"heightMm":h,"files":files},timeout=90)
        if sys.platform=="darwin":
            dest=root/"envelopes.pdf";dest.write_bytes(pdf_document(pages,w,h))
            args=[mac_command("lp"),"-d",p["printer"],"-n","1","-t","FOR-e Envelope","-o","print-scaling=none"]
            if p["paper"]=="custom":args+=["-o",f"media=Custom.{w}x{h}mm"]
            else:args+=["-o",p["paper"]]
            if p["tray"]:args+=["-o",p["tray"]]
            args.append(str(dest))
            output=run(args,timeout=90,env={**os.environ,"LC_ALL":"C"})
            return {"submitted":True,"pages":len(pages),"queue":output.strip()[:250]}
        raise PublicError("目前僅支援 Windows 及 macOS。",503)

def process_job(d):
    if not isinstance(d,dict):raise PublicError("列印格式不正確。")
    size,job=d.get("size"),d.get("jobId")
    if size not in SIZES or not isinstance(job,str) or not re.fullmatch(r"[a-f0-9-]{36}",job):raise PublicError("列印尺寸或工作編號不正確。")
    p=load_config()["profiles"].get(size)
    if not p:raise PublicError(f"尚未設定{NAMES[size]}的印表機與紙匣。",409)
    pages=decode_pages(d.get("pages"),size)
    digest=hashlib.sha256(size.encode()+b"".join(x[0] for x in pages)).hexdigest()
    with JOB_LOCK:
        now=time.time()
        for k in list(JOBS):
            if now-JOBS[k]["time"]>3600:JOBS.pop(k)
        prev=JOBS.get(job)
        if prev:
            if prev["digest"]!=digest:raise PublicError("列印工作編號已使用。",409)
            if prev["state"]=="done":return prev["result"]
            raise PublicError("此工作已送出或結果待確認，請先查看印表機佇列；勿重複列印。",409)
        if any(x["state"]=="pending" for x in JOBS.values()):raise PublicError("另一筆列印中，請稍候。",409)
        if len(JOBS)>=200:raise PublicError("列印工作過多，請稍後重試。",429)
        JOBS[job]={"time":now,"digest":digest,"state":"pending"}
    try:
        result=submit(size,p,pages)
        if not result.get("submitted"):raise PublicError("無法確認送入列印佇列；請先查看印表機。",502)
        with JOB_LOCK:JOBS[job].update(state="done",result=result)
        return result
    except Exception:
        with JOB_LOCK:JOBS[job]["state"]="uncertain"
        raise

class Handler(BaseHTTPRequestHandler):
    server_version="FORE-LocalPrint/1"
    protocol_version="HTTP/1.0"
    def setup(self):
        super().setup()
        self.connection.settimeout(20)
    def log_message(self,*_):pass
    def valid_host(self):
        return self.headers.get("Host")==f"127.0.0.1:{PORT}" and self.client_address[0]=="127.0.0.1"
    def origin_ok(self,path):
        origin=self.headers.get("Origin")
        return origin==SITE if path.startswith("/api/") else origin in (None,LOCAL)
    def has_auth(self):
        token=self.headers.get("X-Fore-Token","")
        return hmac.compare_digest(token.encode("utf-8"),load_config()["token"].encode("utf-8"))
    def reply(self,status,data,*,kind="application/json; charset=utf-8",cors=False):
        body=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type",kind);self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY");self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Connection","close")
        if cors and self.headers.get("Origin")==SITE:
            self.send_header("Access-Control-Allow-Origin",SITE);self.send_header("Vary","Origin")
            self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers","Content-Type, X-Fore-Token")
        self.end_headers()
        if body:
            try:self.wfile.write(body)
            except (BrokenPipeError,ConnectionResetError):pass
    def do_OPTIONS(self):
        path=urllib.parse.urlsplit(self.path).path
        if not self.valid_host() or path not in ("/api/status","/api/print") or self.headers.get("Origin")!=SITE:
            self.reply(403,{"error":"不允許此來源。"});return
        if self.headers.get("Access-Control-Request-Method") not in ("GET","POST"):
            self.reply(403,{"error":"不允許此方法。"});return
        self.reply(204,b"",cors=True)
    def read_json(self):
        if self.headers.get("Transfer-Encoding") or self.headers.get_content_type()!="application/json":
            raise PublicError("僅接受 JSON 格式。",415)
        try:n=int(self.headers.get("Content-Length",""))
        except ValueError:raise PublicError("缺少資料長度。",411)
        if not 0<n<=MAX_BODY:raise PublicError("列印資料過大或為空。",413)
        try:return json.loads(self.rfile.read(n))
        except (ValueError,UnicodeError):raise PublicError("JSON 格式不正確。")
    def do_GET(self):self.dispatch("GET")
    def do_POST(self):self.dispatch("POST")
    def dispatch(self,method):
        route=urllib.parse.urlsplit(self.path);path=route.path;cors=path.startswith("/api/")
        try:
            if not self.valid_host() or not self.origin_ok(path):raise PublicError("無法驗證本機來源。",403)
            if method=="GET" and path=="/":
                page=(ROOT/"settings.html").read_text(encoding="utf-8")
                page=page.replace("__FORE_TOKEN__",html.escape(load_config()["token"],quote=True)).replace("__FORE_VERSION__",VERSION)
                self.reply(200,page.encode("utf-8"),kind="text/html; charset=utf-8");return
            if not self.has_auth():raise PublicError("連線碼不正確，請重新配對。",401)
            if path=="/api/status" and method=="GET":
                d=load_config()
                self.reply(200,{"version":VERSION,"ready":SUPPORTED,"profiles":{k:{"configured":k in d["profiles"],"printer":d["profiles"].get(k,{}).get("printer","")} for k in SIZES}},cors=True);return
            if path=="/api/print" and method=="POST":
                self.reply(200,process_job(self.read_json()),cors=True);return
            if path=="/local/config" and method=="GET":
                self.reply(200,{"platform":sys.platform,"profiles":load_config()["profiles"],"sizes":{k:{"name":NAMES[k],"width":v[0],"height":v[1]} for k,v in SIZES.items()}});return
            if path=="/local/printers" and method=="GET":
                self.reply(200,list_printers());return
            if path=="/local/capabilities" and method=="GET":
                q=urllib.parse.parse_qs(route.query)
                self.reply(200,caps(q.get("printer",[""])[0]));return
            if path=="/local/config" and method=="POST":
                d=self.read_json()
                if not isinstance(d,dict):raise PublicError("設定格式不正確。")
                size=d.get("size")
                profile=validate_profile(size,d.get("profile"))
                with LOCK:
                    c=load_config();c["profiles"][size]=profile;save_config(c)
                self.reply(200,{"saved":True});return
            if path=="/local/rotate" and method=="POST":
                with LOCK:
                    if self.read_json().get("confirm") is not True:raise PublicError("需要確認。")
                    c=load_config();c["token"]=secrets.token_urlsafe(32);save_config(c)
                self.reply(200,{"token":c["token"]});return
            raise PublicError("找不到此功能。",404)
        except PublicError as e:self.reply(e.status,{"error":e.message},cors=cors)
        except (OSError,ValueError,TypeError,AttributeError) as e:
            print("Helper error:",type(e).__name__,file=sys.stderr)
            self.reply(500,{"error":"本機助手處理失敗，請查看本機列印佇列及設定。"},cors=cors)

def main():
    load_config()
    try:server=ThreadingHTTPServer(("127.0.0.1",PORT),Handler)
    except OSError:
        print("Port is in use. Open the existing FOR-e helper if it is already running:",LOCAL)
        return
    print("FOR-e Local Print Helper",VERSION)
    print("Keep this window open. Local settings:",LOCAL)
    print("Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:threading.Timer(.5,lambda:webbrowser.open(LOCAL)).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=="__main__":main()
