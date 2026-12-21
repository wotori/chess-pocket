"""Append-only identity registry for Chess Pocket and Cardputer."""

import gzip
import hashlib
import json
import sqlite3
import unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory

DATA = Path(__file__).resolve().parents[1] / "data"
LEGACY_SHA = "668348872163e84b114681bea95b1e22328799e558251a83617f00b6cad32b0d"
COLUMNS = "day,w,b,result,event,round,moves"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def identity(row):
    day, white, black, _, _, _, moves = row

    def name(value):
        return " ".join(unicodedata.normalize("NFC", value).casefold().split())

    fields = [day, name(white), name(black), " ".join(moves.split())]
    return digest(
        json.dumps(fields, ensure_ascii=False, separators=(",", ":")).encode()
    )


def read_registry(folder):
    raw = (folder / "ids.tsv").read_bytes()
    manifest = json.loads((folder / "manifest.json").read_text())
    if digest(raw) != manifest["registry_sha256"]:
        raise ValueError("ID registry checksum mismatch")
    registry = {}
    for number, line in enumerate(raw.decode().splitlines(), 1):
        key, value = line.split("\t")
        if int(key) != number or value in registry or len(value) != 64:
            raise ValueError(f"Bad registry record {number}")
        registry[value] = number
    if len(registry) != manifest["last_id"]:
        raise ValueError("Incomplete registry")
    return registry


def publish(rows, registry, folder):
    records = {}
    for row in rows:
        key = identity(row)
        if key in records:
            if records[key][3] != row[3]:
                raise ValueError(f"Conflicting results for {key}")
            records[key] = min(row, records[key])
        else:
            records[key] = row
    if not records:
        raise ValueError("Refusing to publish an empty catalog")
    ids = registry.copy()
    for key in sorted(records.keys() - ids.keys()):
        ids[key] = len(ids) + 1
    if len(ids) > 0xFFFFFFFF:
        raise ValueError("Cardputer ID overflow")

    db = sqlite3.connect(":memory:")
    db.execute("""CREATE TABLE games(game_id INTEGER PRIMARY KEY,
        day TEXT,w TEXT,b TEXT,result TEXT,event TEXT,round TEXT,moves TEXT)""")
    ordered = sorted((ids[key], *row) for key, row in records.items())
    db.executemany("INSERT INTO games VALUES(?,?,?,?,?,?,?,?)", ordered)
    db.execute("CREATE INDEX by_date ON games(day)")
    db.commit()
    archive = gzip.compress(db.serialize(), compresslevel=5, mtime=0)
    db.close()
    raw = "".join(f"{i}\t{k}\n" for k, i in ids.items()).encode()
    manifest = dict(
        schema=2,
        games=len(records),
        last_id=len(ids),
        sha256=digest(archive),
        registry_sha256=digest(raw),
    )
    folder.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=folder) as temp:
        stage = Path(temp)
        (stage / "ids.tsv").write_bytes(raw)
        (stage / "archive.sqlite.gz").write_bytes(archive)
        (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        for file in ("ids.tsv", "archive.sqlite.gz", "manifest.json"):
            (stage / file).replace(folder / file)
    print(manifest)


def migrate(source, folder):
    archive = source.read_bytes()
    if digest(archive) != LEGACY_SHA or (folder / "ids.tsv").exists():
        raise ValueError(
            "Migration requires the frozen v1 archive and a new destination"
        )
    db = sqlite3.connect(":memory:")
    db.deserialize(gzip.decompress(archive))
    rows = db.execute(f"SELECT rowid,{COLUMNS} FROM games ORDER BY rowid").fetchall()
    ids = {identity(row[1:]): row[0] for row in rows}
    if len(ids) != 79921 or list(ids.values()) != list(range(1, 79922)):
        raise ValueError("Ambiguous legacy ID")
    publish((row[1:] for row in rows), ids, folder)
