"""Generate the Cardputer index for the original 32 date-ordered CGB1 books."""
import gzip
import hashlib
import sqlite3
import tempfile
import zlib
from pathlib import Path

ARCHIVE = Path(__file__).resolve().parents[3] / 'data/archive.sqlite.gz'
VERSION = '990deaf51166511576fb7d8f4599a0fea6bdc581080725fbfaa20531aa46f0b6'


def catalog():
    data = ARCHIVE.read_bytes()
    if hashlib.sha256(data).hexdigest() != VERSION:
        raise ValueError("Regenerate and verify the SD edition before changing catalog")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'games.db'
        path.write_bytes(gzip.decompress(data))
        db = sqlite3.connect(path)
        try:
            yield from db.execute("select game_id,moves from games order by day desc,game_id")
        finally:
            db.close()


def generate(target):
    with target.open('w') as out:
        out.write('static const uint64_t records[] = {\n')
        for game, moves in catalog():
            out.write(f'0x{zlib.crc32(moves.encode()):08x}{game:08x}ULL,\n')
        out.write('};\n')


if __name__ == '__main__':
    import sys
    import struct
    books = sorted(Path(sys.argv[1]).glob('CP*.cgb'))
    assert len(books) == 32
    for index, (game, moves) in enumerate(catalog()):
        book, row = divmod(index, 2500)
        if row == 0:
            data = books[book].read_bytes()
            assert books[book].name.startswith(f'CP{book+1:02}-')
        offset, length = struct.unpack_from('<IH', data, 48 + row*48)
        actual = b' '.join(data[i:i+9].rstrip(b'\0') for i in range(offset,offset+length*12,12))
        assert actual == moves.encode(), (game, book, row)
    print(index+1, 'game IDs verified')
