from pathlib import Path
import hashlib
import json
import argparse
import zipfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / "package.json").read_text())["version"]
parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path)
output = parser.parse_args().output or root.parent / ("decky-web-games-v" + version + ".zip")
files = [root / name for name in ["main.py", "installer.py", "official_app.py", "shin_hero.py", "updater.py", "display_launcher.py", "plugin.json", "package.json", "README.md", "LICENSE", "CHANGELOG.md"]]
files += [p for p in (root / "assets").rglob("*") if p.is_file()]
files += [root / "dist/index.js"]
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
    for source in files:
        archive.write(source, "decky-pokebonk/" + source.relative_to(root).as_posix())
print(output)
print(hashlib.sha256(output.read_bytes()).hexdigest())
