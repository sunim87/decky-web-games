import base64
import hashlib
import json
import os
import re
import shlex
import subprocess
import tempfile
import urllib.request
from pathlib import Path

from updater import SafeRedirect, ssl_context

REPOSITORY = "CharcherGit/pokebonk-app"
D2_DOWNLOADS = "https://d2survivors.lol/download/"
D2_IMAGE = "D2-Survivors-linux-x64.AppImage"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("D2 다운로드 주소가 변경되었습니다.\nUnexpected D2 download redirect.")


def d2_release(raw):
    """Accept only the single Linux x64 AppImage record in electron-builder's feed."""
    if len(raw) > 65536:
        raise ValueError("D2 버전 정보가 너무 큽니다.\nD2 update metadata is too large.")
    records = re.findall(
        r"^  - url: (D2-Survivors-[0-9.]+-linux-x64\.AppImage)\n"
        r"    sha512: ([A-Za-z0-9+/]{86}==)\n    size: ([0-9]{1,10})$",
        raw.decode("utf-8").replace("\r\n", "\n"), re.M,
    )
    if len(records) != 1 or not 0 < int(records[0][2]) <= 1024**3:
        raise ValueError("D2 Linux 버전 정보를 확인하지 못했습니다.\nInvalid Linux release metadata.")
    name, digest, size = records[0]
    return name, base64.b64decode(digest, validate=True), int(size)


def install_d2(root):
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl_context()))

    def download(filename):
        req = urllib.request.Request(D2_DOWNLOADS + filename, headers={"User-Agent": "Decky-Web-Games"})
        return opener.open(req, timeout=60)

    with download("latest-linux.yml") as feed:
        name, digest, size = d2_release(feed.read(65537))
    root.mkdir(exist_ok=True)
    image = root / D2_IMAGE
    cached = image.is_file() and not image.is_symlink() and image.stat().st_size == size
    if cached:
        with image.open("rb") as src:
            cached = hashlib.file_digest(src, "sha512").digest() == digest
    with tempfile.TemporaryDirectory(dir=root) as folder:
        if not cached:
            staged = Path(folder) / D2_IMAGE
            checksum = hashlib.sha512()
            with download(name) as src, staged.open("xb") as dst:
                while block := src.read(1024 * 1024):
                    if dst.tell() + len(block) > size:
                        raise ValueError("D2 앱 크기가 다릅니다.\nUnexpected D2 app size.")
                    checksum.update(block)
                    dst.write(block)
            with staged.open("rb") as src:
                header = src.read(20)
            if (staged.stat().st_size != size or checksum.digest() != digest
                    or header[:6] != b"\x7fELF\x02\x01" or header[8:11] != b"AI\x02"
                    or header[18:20] != b"\x3e\x00"):
                raise ValueError("D2 Linux 앱 검증에 실패했습니다.\nD2 Linux app verification failed.")
            staged.chmod(0o755)
            staged.replace(image)
        else:
            image.chmod(0o755)
        launcher = Path(folder) / "launch.sh"
        launcher.write_text(
            "#!/bin/sh\nunset LD_PRELOAD LD_LIBRARY_PATH\n"
            'cd "$(dirname "$0")" || exit 1\n'
            f'exec "./{D2_IMAGE}" --ozone-platform=x11 --lang=ko --start-fullscreen "$@"\n',
            encoding="utf-8", newline="\n",
        )
        launcher.chmod(0o755)
        launcher.replace(root / "launch.sh")
    return root / "launch.sh"


def install(root):
    opener = urllib.request.build_opener(
        SafeRedirect(), urllib.request.HTTPSHandler(context=ssl_context())
    )
    request = urllib.request.Request(
        f"https://api.github.com/repos/{REPOSITORY}/releases/latest",
        headers={"User-Agent": "Decky-Web-Games"},
    )
    with opener.open(request, timeout=30) as response:
        release = json.load(response)
    tag = release["tag_name"]
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        raise ValueError("Unexpected Pokebonk release tag.")
    name = f"PokeBonk-{tag[1:]}-linux-x86_64.AppImage"
    asset = next((asset for asset in release["assets"] if asset["name"] == name), None)
    if asset is None:
        raise ValueError("The Pokebonk release has no Linux x86_64 AppImage.")
    digest = asset.get("digest", "")
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
        raise ValueError("The Pokebonk release has no SHA-256 digest.")

    root.mkdir(exist_ok=True)
    payload = root / f"{tag}-{digest[7:19]}"
    if not (payload / "squashfs-root/AppRun").is_file():
        with tempfile.TemporaryDirectory(dir=root) as folder:
            staging = Path(folder)
            image = staging / name
            url = f"https://github.com/{REPOSITORY}/releases/download/{tag}/{name}"
            checksum = hashlib.sha256()
            with opener.open(url, timeout=60) as response, image.open("wb") as output:
                size = 0
                while chunk := response.read(1024 * 1024):
                    size += len(chunk)
                    if size > asset["size"]:
                        raise ValueError("Unexpected Pokebonk download size.")
                    checksum.update(chunk)
                    output.write(chunk)
            if size != asset["size"] or "sha256:" + checksum.hexdigest() != digest:
                raise ValueError("Pokebonk download checksum mismatch.")
            image.chmod(0o700)
            subprocess.run([str(image), "--appimage-extract"], cwd=staging,
                           stdout=subprocess.DEVNULL, check=True, timeout=180)
            if not (staging / "squashfs-root/AppRun").is_file():
                raise ValueError("The Pokebonk package has no launcher.")
            image.unlink()
            os.replace(staging, payload)

    launcher = root / "launch.sh"
    temporary = root / "launch.tmp"
    working = shlex.quote(str(payload / "squashfs-root"))
    temporary.write_text(
        "#!/bin/sh\nunset LD_PRELOAD LD_LIBRARY_PATH\n"
        f"cd {working} || exit 1\n"
        'exec ./AppRun --ozone-platform=x11 "$@"\n',
        encoding="utf-8", newline="\n",
    )
    temporary.chmod(0o755)
    temporary.replace(launcher)
    return launcher
