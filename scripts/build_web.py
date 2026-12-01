"""Assemble the static GitHub Pages site in dist/web."""

import json
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
site = root / "dist/web"
data = Path("pptx_extracted")
manifest = data / "slides.json"
records = json.loads((root / manifest).read_text(encoding="utf-8"))
images = {data / row["image_path"] for row in records}

if site.exists():
    shutil.rmtree(site)
site.mkdir(parents=True)
for name in ("index.html", "viewer.css", "viewer.js", "answers.js"):
    shutil.copyfile(root / "app" / name, site / name)
for asset in [manifest, *sorted(images)]:
    (site / asset).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / asset, site / asset)
print(f"Built {site} with {len(records)} slides and {len(images)} images")
