import base64
import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import official_app as app


IMAGE = b"\x7fELF\x02\x01\x01\x00AI\x02" + bytes(7) + b"\x3e\x00linux-test"
NAME = "D2-Survivors-20261217.2-linux-x64.AppImage"


def feed(image=IMAGE, name=NAME):
    digest = base64.b64encode(hashlib.sha512(image).digest()).decode()
    return (f"version: 2026.1217.2\nfiles:\n  - url: {name}\n    sha512: {digest}\n"
            f"    size: {len(image)}\n    blockMapSize: 123\npath: {name}\nsha512: {digest}\n").encode()


class NativeD2Tests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "folder with spaces"
        opener = patch("official_app.urllib.request.build_opener")
        self.http = opener.start().return_value.open
        self.addCleanup(opener.stop)

    def test_install_and_verified_cache(self):
        self.http.side_effect = [io.BytesIO(feed()), io.BytesIO(IMAGE), io.BytesIO(feed())]
        script = app.install_d2(self.root)
        self.assertEqual(script, app.install_d2(self.root))
        self.assertIn("--lang=ko", script.read_text())
        self.assertEqual((self.root / app.D2_IMAGE).read_bytes(), IMAGE)
        self.assertEqual([call.args[0].full_url for call in self.http.call_args_list],
                         [app.D2_DOWNLOADS + f for f in ["latest-linux.yml", NAME, "latest-linux.yml"]])

    def test_incomplete_tampered_oversize_or_wrong_format_does_not_replace(self):
        self.root.mkdir()
        previous = self.root / app.D2_IMAGE
        previous.write_bytes(b"old")
        for metadata, data in [(feed(), IMAGE[:-1]), (feed(), IMAGE+b"x"), (feed(), IMAGE[:-1]+b"x"),
                               (feed(b"bad"), b"bad")]:
            self.http.side_effect = [io.BytesIO(metadata), io.BytesIO(data)]
            with self.assertRaises(ValueError):
                app.install_d2(self.root)
            self.assertEqual(previous.read_bytes(), b"old")
            self.assertEqual(list(self.root.iterdir()), [previous])

    def test_refuse_ambiguous_or_nonlocal_metadata_and_redirects(self):
        for metadata in (feed()*2, feed(name="../"+NAME), feed(name="https://example.org/"+NAME),
                         feed().replace(f"size: {len(IMAGE)}".encode(), b"size: 9999999999"), bytes(65537)):
            with self.assertRaises(ValueError):
                app.d2_release(metadata)
        with self.assertRaises(ValueError):
            app.NoRedirect().redirect_request(None,None,302,"",{}, "https://example.org/")
