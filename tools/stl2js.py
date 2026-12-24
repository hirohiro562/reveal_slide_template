import base64, json, pathlib, struct, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

src = pathlib.Path(sys.argv[1])      # コマンドで渡したファイル
name = src.stem                      # mug.stl → "mug"
raw = src.read_bytes()

n = struct.unpack_from("<I", raw, 80)[0] if len(raw) >= 84 else -1
if len(raw) != 84 + 50 * n:
    sys.exit(f"{src} はバイナリ形式の STL ではありません")

data = {"stl": base64.b64encode(raw).decode()}
out = ROOT / "js" / f"stl-{name}.js"
out.write_text(
    "// stl2js.py が生成。手で編集しない\n"
    "window.DATA = window.DATA || {};\n"
    f"window.DATA[{json.dumps(name)}] = {json.dumps(data)};\n",
    encoding="utf-8")
print("wrote", out, "三角形", n)