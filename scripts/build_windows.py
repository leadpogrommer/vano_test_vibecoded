"""Build a portable Windows x64 release using the official Electron ZIP."""

import argparse
import hashlib
import json
import shutil
import tempfile
import urllib.request
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
APP_NAME = "Vano test"
VERSION = "43.8.9"
RUNTIME = f"electron-v{VERSION}-win32-x64.zip"
URL = f"https://github.com/electron/electron/releases/download/v{VERSION}/{RUNTIME}"
# From SHASUMS256.txt in the same Electron release.
SHA256 = "cbbf40da8afa3990ce5ff84fa7bef78c531fd46e8202f3d4527a21437a7eeb9c"


def build(runtime, output):
    digest = hashlib.sha256()
    with runtime.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != SHA256:
        raise ValueError(f"Checksum mismatch for {RUNTIME}")

    manifest = ROOT / "pptx_extracted/slides.json"
    records = json.loads(manifest.read_text(encoding="utf-8"))
    images = {manifest.parent / record["image_path"] for record in records}
    app_files = [file for file in (ROOT / "app").rglob("*") if file.is_file()]
    with ZipFile(runtime) as electron, ZipFile(output, "w", ZIP_DEFLATED, compresslevel=6) as release:
        for entry in electron.infolist():
            if entry.is_dir() or entry.filename == "resources/default_app.asar":
                continue
            name = f"{APP_NAME}.exe" if entry.filename == "electron.exe" else entry.filename
            with electron.open(entry) as source, release.open(f"{APP_NAME}/{name}", "w") as dest:
                shutil.copyfileobj(source, dest)
        for file in sorted([ROOT / "package.json", manifest, *images, *app_files]):
            release.write(file, f"{APP_NAME}/resources/app/" + file.relative_to(ROOT).as_posix())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-zip", type=Path, help="Use a previously downloaded runtime ZIP")
    args = parser.parse_args()
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    archive_name = APP_NAME.replace(" ", "-")
    output = ROOT / "dist" / f"{archive_name}-{version}-windows-x64.zip"
    output.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        runtime = args.runtime_zip
        if runtime is None:
            runtime = Path(temp) / RUNTIME
            print(f"Downloading {RUNTIME}", flush=True)
            urllib.request.urlretrieve(URL, runtime)
        archive = Path(temp) / output.name
        build(runtime, archive)
        archive.replace(output)
    print(output)


if __name__ == "__main__":
    main()
