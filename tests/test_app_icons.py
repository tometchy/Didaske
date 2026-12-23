"""Verify the shared icon assets and the critical platform integration."""
import json
import struct
import unittest
import zlib
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
ICONS = APP / "src-tauri/icons"

def png_size_and_pixels(data):
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos, compressed = 8, bytearray()
    while pos < len(data):
        length, kind = struct.unpack_from(">I4s", data, pos)
        payload = data[pos+8:pos+8+length]
        assert zlib.crc32(kind + payload) == struct.unpack_from(">I", data, pos+8+length)[0]
        if kind == b"IHDR":
            w, h, depth, color, *_ = struct.unpack(">IIBBBBB", payload)
            assert (depth, color) == (8, 6)
        elif kind == b"IDAT":
            compressed.extend(payload)
        pos += length + 12
    raw = zlib.decompress(compressed)
    stride = 1 + 4*w
    assert len(raw) == stride*h
    assert all(raw[y*stride] == 0 for y in range(h))
    def pixel(x, y):
        offset = y*stride + 1 + 4*x
        return tuple(raw[offset:offset+4])
    return w, h, pixel

class SharedIconTests(unittest.TestCase):
    def assert_icon(self, data, size):
        w, h, pixel = png_size_and_pixels(data)
        self.assertEqual((w, h), (size, size))
        self.assertEqual(pixel(w//3, h//3), (53,69,88,255))
        self.assertEqual(pixel(w//10, h//2), (41,50,58,255))
        self.assertEqual(pixel(w*9//16, h//2), (255,255,255,255))
    def test_running_window_uses_flatpak_desktop_id(self):
        config = json.loads((APP/"src-tauri/tauri.conf.json").read_text())
        self.assertTrue(config["app"]["enableGTKAppId"])
        identifier = config["identifier"]
        desktop = (APP/"src-tauri/flatpak"/(identifier+".desktop")).read_text()
        self.assertIn("Icon="+identifier, desktop)
        self.assertIn("StartupWMClass="+identifier, desktop)
    def test_native_rasters(self):
        for name, size in (("icon.png",128),("256x256.png",256),("512x512.png",512)):
            self.assert_icon((ICONS/name).read_bytes(), size)
    def test_favicon_matches_windows_and_native_sizes(self):
        data = (APP/"public/favicon.ico").read_bytes()
        self.assertEqual(data, (ICONS/"icon.ico").read_bytes())
        self.assertEqual(struct.unpack_from("<HHH",data), (0,1,7))
        for index, size in enumerate((16,24,32,48,64,128,256)):
            w,h,_,_,planes,bits,length,offset = struct.unpack_from("<BBBBHHII",data,6+16*index)
            self.assertEqual((w,h,planes,bits),(size%256,size%256,1,32))
            payload = data[offset:offset+length]
            self.assertEqual(png_size_and_pixels(payload)[:2], (size,size))
            if size >= 128:
                self.assert_icon(payload,size)
                file = "icon.png" if size == 128 else "256x256.png"
                self.assertEqual(payload, (ICONS/file).read_bytes())
    def test_vector_uses_site_palette(self):
        root = ElementTree.parse(APP/"public/favicon.svg").getroot()
        self.assertEqual(root.attrib["viewBox"],"0 0 128 128")
        fills = {e.attrib.get("fill") for e in root.iter()}
        self.assertTrue({"#354558","#29323a","#ffffff"} <= fills)
        css = (APP/"src/styles/reader.css").read_text()
        self.assertIn("--primary:#354558", css)
        self.assertIn("--ink:#29323a", css)
