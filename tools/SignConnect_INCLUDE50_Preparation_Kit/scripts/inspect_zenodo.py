import json
import shutil
import urllib.request

total, used, free = shutil.disk_usage("C:/")
print(f"C: Total={total/1e9:.1f} GB, Free={free/1e9:.1f} GB")

req = urllib.request.Request(
    "https://zenodo.org/api/records/4010759",
    headers={"User-Agent": "SignConnect/1.0"},
)
with urllib.request.urlopen(req, timeout=20) as r:
    data = json.loads(r.read().decode())

files = data.get("files", [])
print("Total files on Zenodo 4010759:", len(files))
total_bytes = sum(f.get("size", 0) for f in files)
print(f"Total size: {total_bytes/1e9:.2f} GB")
for f in sorted(files, key=lambda x: x["key"]):
    print(f"  {f['key']:45s}  {f['size']/1e6:8.1f} MB")
