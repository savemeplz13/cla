"""Dependency-free Pages build: hash every deployed file and stamp the service worker."""
from pathlib import Path
import hashlib, json, shutil
root=Path(__file__).resolve().parent.parent
out=root/'dist'
files=['index.html','share.html','share-owner.js','share-view.js','interaction.js','pwa.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','sw.js','_worker.js','_headers','_routes.json']
h=hashlib.sha256()
for name in files:
    h.update(name.encode());h.update((root/name).read_bytes())
version=h.hexdigest()[:20]
if out.exists(): shutil.rmtree(out)
for name in files:
    target=out/name;target.parent.mkdir(parents=True,exist_ok=True)
    if name=='sw.js': target.write_text((root/name).read_text().replace('__CLA_VERSION__',version))
    else: shutil.copyfile(root/name,target)
(out/'version.json').write_text(json.dumps({'version':version}))
print('CLA build',version)
