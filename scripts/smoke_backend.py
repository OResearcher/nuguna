"""Exercise PDF import and HTTP image resizing in the actual frozen artifact."""
from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path


def probe_pdf() -> bytes:
    # A real text page, generated without importing the dependencies that the
    # artifact is supposed to contain. This catches missing pdfium / Pillow.
    content = b"BT /F1 18 Tf 72 700 Td (EasyRead packaging smoke test.) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(content)).encode() + b" >>\nstream\n" + content + b"\nendstream",
    ]
    data = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(data))
        data.extend(f"{i} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref = len(data)
    data.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for offset in offsets[1:]:
        data.extend(f"{offset:010} 00000 n \n".encode())
    data.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(data)


def probe_film(exe: Path, home: Path) -> None:
    """설명 영상: 본보기와 도구 안내가 담겼고, 그중 한 편이 예행연습을 거쳐 담긴 Manim 으로 나눠 렌더되는가（Windows 설치 파일에만 있다）."""
    visuals = exe.parent / "_internal" / "easyread" / "study" / "visuals"
    films, guides = sorted((visuals / "films").glob("*.film")), sorted((visuals / "kit").glob("GUIDE*.md"))
    assert len(films) >= 5 and len(guides) >= 2, f"본보기 {len(films)}편, 안내 {len(guides)}개만 담겼다: {visuals}"
    work, out = home / "film", home / "film-out"
    work.mkdir()
    out.mkdir()
    code = next(f for f in films if f.stem == "tau").read_text(encoding="utf-8")
    lesson = work / "lesson.py"
    lesson.write_text(code, encoding="utf-8")

    def run(*args):
        done = subprocess.run([str(exe), "--manim-render", *map(str, args)], cwd=work, env=dict(os.environ, PYTHONUTF8="1"),
                              capture_output=True, text=True, encoding="utf-8", timeout=600)
        if done.returncode:
            raise RuntimeError(done.stderr[-3000:] or done.stdout[-3000:])
        assert "parts:" not in done.stderr, done.stderr[-3000:]  # 나눠 그리지 못해 혼자 그렸다
        return done.stdout

    page = run("--manual", "Brace")
    assert "class BraceExample" in page and "basics" in page, f"Manim 공식 설명이 담기지 않았다: {page[:500]}"
    seen = json.loads(run("--check", lesson, out, "check").strip().splitlines()[-1])
    assert (out / seen["sheet"]).is_file() and len(seen["sections"]) >= 5, seen
    note = {"nudges": seen["nudges"], "beats": [s["dur"] for s in seen["sections"]]}
    lesson.write_text(f"{code}\n# nuguna: {json.dumps(note, ensure_ascii=False)}\n", encoding="utf-8")
    result = json.loads(run(lesson, out, "probe").strip().splitlines()[-1])
    assert (out / result["file"]).stat().st_size > 100_000 and (out / result["poster"]).is_file(), result
    assert len(result["sections"]) >= 5 and len(result["cues"]) >= 5 and result["dur"] > 30, result
    print(f"PASS: frozen Manim film, {result['dur']}s, {len(result['sections'])} chapters")


def main():
    root = Path(__file__).resolve().parents[1]
    exe = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "build" / "backend" / ("easyread-backend.exe" if os.name == "nt" else "easyread-backend")
    with tempfile.TemporaryDirectory(prefix="easyread-frozen-smoke-") as tmp:
        home = Path(tmp)
        pdf = home / "probe.pdf"
        pdf.write_bytes(probe_pdf())
        env = dict(os.environ, EASYREAD_HOME=str(home), EASYREAD_LIBRARY=str(home / "library"), PYTHONUTF8="1")
        (home / "config.json").write_text(json.dumps({"engine": "none"}), encoding="utf-8")
        imported = subprocess.run([str(exe), "import", str(pdf), "--no-translate"], env=env, capture_output=True, text=True, encoding="utf-8", timeout=120)
        if imported.returncode:
            raise RuntimeError(imported.stderr or imported.stdout)
        ws = next((home / "library").iterdir())
        paper = json.loads((ws / "paper.json").read_text(encoding="utf-8"))
        assert len(paper["meta"]["pages"]) == 1, paper
        text = (ws / "extract" / "page-001.txt").read_text(encoding="utf-8")
        assert "EasyRead packaging smoke test" in text, text
        chars = json.loads((ws / "extract" / "page-001.chars.json").read_text(encoding="utf-8"))
        assert chars, "PDFium did not extract coordinates"
        paper["blocks"] = [{"id": "eq1", "type": "math", "page": 1, "tex": r"\frac{1}{2}"}]
        (ws / "paper.json").write_text(json.dumps(paper), encoding="utf-8")
        output = home / "serve.log"
        with output.open("w", encoding="utf-8") as log:
            proc = subprocess.Popen([str(exe), "serve", "--port", "0"], env=env, stdout=log, stderr=log)
            try:
                import re
                url = None
                for _ in range(100):
                    if proc.poll() is not None:
                        raise RuntimeError(output.read_text(encoding="utf-8"))
                    match = re.search(r"EasyRead 已启动：(http://127\.0\.0\.1:\d+)", output.read_text(encoding="utf-8"))
                    if match:
                        url = match[1]
                        break
                    time.sleep(0.1)
                assert url, "frozen service failed to start"
                with urllib.request.urlopen(url, timeout=10) as response:
                    assert b"Nuguna" in response.read()
                with urllib.request.urlopen(f"{url}/api/p/{ws.name}/export?format=epub", timeout=20) as response:
                    with zipfile.ZipFile(io.BytesIO(response.read())) as book:
                        assert b'<path' in book.read("OEBPS/math/eq-1.svg"), "Missing EPUB formula outlines"
                        print("PASS: frozen EPUB equation export")
                rel = paper["meta"]["pages"][0]["img"]
                for width in (1000, 1200, 1400, 1600):
                    with urllib.request.urlopen(f"{url}/p/{ws.name}/{rel}?w={width}", timeout=15) as response:
                        assert response.status == 200
                        data = response.read()
                        assert data[:4] == b"RIFF" and data[8:12] == b"WEBP", data[:80]
                    if width < 1468:  # the 612 pt source was rendered at 2.4x
                        assert (ws / "pages" / f"w{width}" / "page-001.webp").is_file(), "resizing did not run"
            finally:
                if os.name == "nt":  # onefile 在 Windows 上是两层进程，只杀外层的话里层还占着 easyread.log，临时目录删不掉
                    subprocess.run(["taskkill", "/pid", str(proc.pid), "/t", "/f"], capture_output=True)
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
        if os.name == "nt":
            probe_film(exe, home)
        print("PASS: frozen PDF render, text, character coordinates, Web UI, original images at 1000/1200/1400/1600px")


if __name__ == "__main__":
    main()
