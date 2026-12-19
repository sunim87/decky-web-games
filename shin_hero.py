import shutil
import stat
import tempfile
import urllib.request
import zipfile
from pathlib import PurePosixPath
from urllib.parse import urlsplit

URL = "https://play.shin-hero.com/windows"
EXE = "shin-hero.exe"
MAX_DOWNLOAD = 2 * 1024**3
MAX_EXPANDED = 5 * 1024**3


def install(target):
    exe = target / EXE
    if exe.is_file() and (target / "shin-hero-game.exe").is_file() and (target / "data").is_dir():
        return exe
    if target.exists():
        raise RuntimeError("신영걸전 설치 폴더가 불완전합니다.")
    with tempfile.TemporaryDirectory(prefix="shin-hero-", dir=target.parent) as tmp:
        from pathlib import Path
        archive_path = Path(tmp) / "game.zip"
        staged = Path(tmp) / "windows"
        staged.mkdir()
        with urllib.request.urlopen(URL, timeout=60) as response, archive_path.open("wb") as output:
            origin = urlsplit(response.geturl())
            if origin.scheme != "https" or origin.hostname != "play.shin-hero.com":
                raise RuntimeError("신영걸전 공식 다운로드 주소를 확인하지 못했습니다.")
            size = 0
            while chunk := response.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_DOWNLOAD:
                    raise RuntimeError("신영걸전 다운로드 파일이 너무 큽니다.")
                output.write(chunk)
        with zipfile.ZipFile(archive_path) as archive:
            entries = archive.infolist()
            if sum(entry.file_size for entry in entries) > MAX_EXPANDED:
                raise RuntimeError("신영걸전 압축 해제 용량을 초과했습니다.")
            for entry in entries:
                parts = PurePosixPath(entry.filename).parts
                if (not parts or not parts[0].startswith("shin-hero-")
                        or any(part in {"..", "/"} or ":" in part or chr(92) in part for part in parts)
                        or stat.S_ISLNK(entry.external_attr >> 16)):
                    raise RuntimeError("신영걸전 ZIP 경로가 올바르지 않습니다.")
                path = staged.joinpath(*parts[1:])
                if entry.is_dir():
                    path.mkdir(exist_ok=True, parents=True)
                else:
                    path.parent.mkdir(exist_ok=True, parents=True)
                    with archive.open(entry) as source, path.open("xb") as file:
                        shutil.copyfileobj(source, file)
        for name in (EXE, "shin-hero-game.exe"):
            with (staged / name).open("rb") as file:
                if file.read(2) != b"MZ":
                    raise RuntimeError("신영걸전 실행 파일을 확인하지 못했습니다.")
        if not (staged / "data").is_dir():
            raise RuntimeError("신영걸전 게임 데이터가 없습니다.")
        staged.rename(target)
    return exe
