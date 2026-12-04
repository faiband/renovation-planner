#!/usr/bin/env python3
"""Liest Bauprogramm.xlsx und erzeugt data/seed.js (Startdaten der Web-App).

Nur Python-Standardbibliothek. Aufruf (im Projektordner):
    python3 tools/excel_to_seed.py [Bauprogramm.xlsx]

Blatt mit Kopfzeile Raum | Handwerker | Arbeiten -> Tätigkeiten
(mehrere Arbeiten in einer Zelle, durch Zeilenumbruch getrennt, werden einzelne Tätigkeiten).
Blatt mit Kopfzeile Raum | Handwerker (ohne Arbeiten) -> Stammlisten (Reihenfolge).
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "pr": "http://schemas.openxmlformats.org/package/2006/relationships"}
ROOT = Path(__file__).resolve().parent.parent


def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_sheets(path):
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", NS):
            parts = [t.text or "" for t in si.findall("m:t", NS)]
            parts += [t.text or "" for t in si.findall("m:r/m:t", NS)]
            shared.append("".join(parts))
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    targets = {r.get("Id"): r.get("Target") for r in rels.findall("pr:Relationship", NS)}
    sheets = {}
    for s in wb.find("m:sheets", NS):
        target = targets[s.get("{%s}id" % NS["r"])]
        target = target.lstrip("/") if target.startswith("/") else "xl/" + target
        root = ET.fromstring(z.read(target))
        rows = []
        for row in root.iter("{%s}row" % NS["m"]):
            vals = []
            for c in row.findall("m:c", NS):
                i = col_index(c.get("r"))
                v = c.find("m:v", NS)
                if c.get("t") == "s" and v is not None:
                    val = shared[int(v.text)]
                elif c.get("t") == "inlineStr":
                    val = "".join(t.text or "" for t in c.iter("{%s}t" % NS["m"]))
                else:
                    val = v.text if v is not None else ""
                while len(vals) <= i:
                    vals.append("")
                vals[i] = val
            rows.append(vals)
        sheets[s.get("name")] = rows
    return sheets


def header_map(row):
    return {str(v).strip().lower(): i for i, v in enumerate(row) if str(v).strip()}


def build_seed(sheets):
    rooms, trades, tasks = [], [], []

    def add(lst, v):
        if v and v not in lst:
            lst.append(v)

    # Stammlisten zuerst (bestimmen die Reihenfolge)
    for rows in sheets.values():
        if not rows:
            continue
        h = header_map(rows[0])
        if "raum" in h and "handwerker" in h and "arbeiten" not in h:
            for r in rows[1:]:
                add(rooms, (r[h["raum"]] if h["raum"] < len(r) else "").strip())
                add(trades, (r[h["handwerker"]] if h["handwerker"] < len(r) else "").strip())

    for rows in sheets.values():
        if not rows:
            continue
        h = header_map(rows[0])
        if not {"raum", "handwerker", "arbeiten"} <= h.keys():
            continue
        for r in rows[1:]:
            get = lambda k: (r[h[k]] if h[k] < len(r) else "").strip()
            room, trade = get("raum"), get("handwerker")
            if not room and not trade:
                continue
            add(rooms, room)
            add(trades, trade)
            for line in re.split(r"\r?\n", get("arbeiten")):
                line = line.strip()
                if line:
                    tasks.append({"room": room, "trade": trade, "title": line})
    return {"rooms": rooms, "trades": trades, "tasks": tasks}


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "Bauprogramm.xlsx"
    seed = build_seed(read_sheets(src))
    out = ROOT / "data" / "seed.js"
    out.parent.mkdir(exist_ok=True)
    out.write_text(
        "// Automatisch erzeugt aus %s durch tools/excel_to_seed.py – nicht von Hand bearbeiten.\n"
        "window.SEED = %s;\n" % (src.name, json.dumps(seed, ensure_ascii=False, indent=1)),
        encoding="utf-8")
    print(f"{len(seed['tasks'])} Tätigkeiten, {len(seed['rooms'])} Räume, "
          f"{len(seed['trades'])} Handwerker -> {out}")


if __name__ == "__main__":
    main()
