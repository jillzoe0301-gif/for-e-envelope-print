import base64, importlib.util, io, json, pathlib, tempfile, threading, unittest, urllib.request, urllib.error, uuid
from unittest.mock import patch
from PIL import Image
SPEC=importlib.util.spec_from_file_location("helper", pathlib.Path(__file__).parent.parent/"local-print-helper"/"helper.py")
h=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(h)
class HelperTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory()
  self.oldDir,self.oldPath=h.CONFIG_DIR,h.CONFIG_PATH
  h.CONFIG_DIR=pathlib.Path(self.tmp.name);h.CONFIG_PATH=h.CONFIG_DIR/"config.json"
  h.JOBS.clear()
  self.token=h.load_config()["token"]
 def tearDown(self):
  h.CONFIG_DIR,h.CONFIG_PATH=self.oldDir,self.oldPath
  self.tmp.cleanup()
 def jpeg(self,size):
  w,hh=h.SIZES[size];a=Image.new("RGB",(round(w*300/25.4),round(hh*300/25.4)),(255,255,255));buf=io.BytesIO();a.save(buf,"JPEG");return base64.b64encode(buf.getvalue()).decode()
 def test_dimensions_pdf(self):
  import fitz
  d=h.decode_pages([self.jpeg("large")]*3,"large")
  pdf=fitz.open(stream=h.pdf_document(d,*h.SIZES["large"]),filetype="pdf")
  self.assertEqual(len(pdf),3)
  self.assertAlmostEqual(pdf[0].rect.width,359*72/25.4,places=2)
  self.assertAlmostEqual(pdf[0].rect.height,248*72/25.4,places=2)
  with self.assertRaises(h.PublicError):h.decode_pages([self.jpeg("small")]*3,"small")
  with self.assertRaises(h.PublicError):h.decode_pages([self.jpeg("small")],"large")
 def test_idempotent(self):
  c=h.load_config();c["profiles"]["small"]={"printer":"mock","paper":"custom","tray":""};h.save_config(c)
  j={"size":"small","jobId":str(uuid.uuid4()),"pages":[self.jpeg("small")]}
  with patch.object(h,"submit",return_value={"submitted":True,"pages":1}) as f:
   self.assertEqual(h.process_job(j)["pages"],1);self.assertEqual(h.process_job(j)["pages"],1);self.assertEqual(f.call_count,1)
 def test_http_origin_and_token(self):
  server=h.ThreadingHTTPServer(("127.0.0.1",0),h.Handler);port=server.server_port
  oldPort,oldLocal=h.PORT,h.LOCAL;h.PORT=port;h.LOCAL=f"http://127.0.0.1:{port}"
  th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
  def req(path,origin=None,token=None,method="GET"):
   headers={}
   if origin:headers["Origin"]=origin
   if token:headers["X-Fore-Token"]=token
   if method=="OPTIONS":headers["Access-Control-Request-Method"]="POST"
   try:return urllib.request.urlopen(urllib.request.Request(h.LOCAL+path,headers=headers,method=method))
   except urllib.error.HTTPError as e:return e
  try:
   self.assertEqual(req("/api/status",h.SITE,self.token).code,200)
   self.assertEqual(req("/api/status",h.SITE,"bad").code,401)
   self.assertEqual(req("/api/status","https://example.com",self.token).code,403)
   self.assertEqual(req("/api/print",h.SITE,method="OPTIONS").headers["Access-Control-Allow-Origin"],h.SITE)
   self.assertIsNone(req("/local/config",h.SITE,self.token).headers.get("Access-Control-Allow-Origin"))
   self.assertEqual(req("/local/config",h.LOCAL,self.token).code,200)
   page=req("/").read();self.assertIn(self.token.encode(),page)
  finally:server.shutdown();server.server_close();th.join();h.PORT,h.LOCAL=oldPort,oldLocal
if __name__=="__main__":unittest.main()
