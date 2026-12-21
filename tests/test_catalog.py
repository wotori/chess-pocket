import gzip
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from scripts.catalog import COLUMNS, DATA, digest, identity, publish, read_registry


def database(folder):
    db = sqlite3.connect(":memory:")
    db.deserialize(gzip.decompress((folder / "archive.sqlite.gz").read_bytes()))
    return db


class CatalogTests(unittest.TestCase):
    def test_published_catalog(self):
        manifest = json.loads((DATA / "manifest.json").read_text())
        self.assertEqual(
            digest((DATA / "archive.sqlite.gz").read_bytes()), manifest["sha256"]
        )
        registry = read_registry(DATA)
        db = database(DATA)
        self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        records = db.execute(f"SELECT game_id,{COLUMNS} FROM games")
        for game_id, *row in records:
            self.assertEqual(registry[identity(row)], game_id)
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM games").fetchone()[0], manifest["games"]
        )
        # Frozen identity assignments from the entire original rowid edition.
        first = (DATA / "ids.tsv").read_bytes().splitlines(keepends=True)[:79921]
        self.assertEqual(
            digest(b"".join(first)),
            "6d8fa4727210534701b2b09ff973e546e24fab0b87981b9485366b01006c710e",
        )

    def test_removal_return_and_existing_bookmark(self):
        a = (
            "1972-07-23",
            "Fischer",
            "Spassky",
            "1-0",
            "Reykjavik",
            "6",
            "c4 e6 Nf3 d5",
        )
        b = ("1972", "Spassky", "Fischer", "1-0", "Reykjavik", "1", "d4 Nf6 c4 e6")
        new = ("1910", "A", "B", "1-0", "Match", "2", "d4 d5 c4 e6")
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            registry = {identity(a): 1, identity(b): 2}
            publish([b, a], registry, path)
            publish([new, b], read_registry(path), path)
            self.assertEqual(
                database(path)
                .execute("SELECT game_id FROM games ORDER BY game_id")
                .fetchall(),
                [(2,), (3,)],
            )
            corrected = (*a[:4], "World Championship", *a[5:])
            publish([new, corrected, b], read_registry(path), path)
            db = database(path)
            db.executescript(Path("drizzle/0000_chess.sql").read_text())
            db.execute(
                "INSERT INTO study VALUES('user',1,3,4,0,123,'title','1-0','encoded')"
            )
            game = db.execute("""SELECT moves,ply FROM
                (SELECT games.moves,study.ply FROM study JOIN games ON study.game=games.game_id
                WHERE owner='user')""").fetchone()
            self.assertEqual(game, (a[-1], 3))
            with self.assertRaises(ValueError):
                publish([], read_registry(path), path)
            (path / "ids.tsv").write_text("bad")
            with self.assertRaises(ValueError):
                read_registry(path)
