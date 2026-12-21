"""Build CPPlayers.idx for the verified CP01–CP32 edition."""
from collections import defaultdict
from pathlib import Path
import gzip
import hashlib
import sqlite3
import struct
import sys
import tempfile
import unicodedata
from catalog import ARCHIVE, VERSION


def latin(s):
    return unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode() or '?'


def build(path):
    raw = ARCHIVE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != VERSION:
        raise ValueError('Wrong catalog edition')
    with tempfile.TemporaryDirectory() as tmp:
        source = Path(tmp) / 'catalog.db'
        source.write_bytes(gzip.decompress(raw))
        db = sqlite3.connect(source)
        games = db.execute('SELECT w,b,day FROM games ORDER BY day DESC,game_id').fetchall()
        db.close()
    players = sorted({name for w,b,_ in games for name in (w,b)}, key=lambda n:(latin(n).lower(),n))
    lookup = {name:i for i,name in enumerate(players)}
    rows = defaultdict(list)
    for index,(white,black,date) in enumerate(games):
        for color,(player,other) in enumerate(((white,black),(black,white))):
            if color and white == black:
                continue
            rows[player].append(struct.pack('<IHH',index | color<<31,lookup[other],int(date[:4] or 0)))
    offset = 8 + 40*len(players)
    with path.open('wb') as f:
        f.write(struct.pack('<4sI',b'CPP1',len(players)))
        for name in players:
            label = latin(name).encode()
            assert len(label)<32 and len(rows[name])<65536
            f.write(struct.pack('<32sII',label,offset,len(rows[name])))
            offset += 8*len(rows[name])
        for name in players:
            f.writelines(rows[name])
        assert f.tell()==offset
    print(len(players), 'players',len(games),'games',offset,'bytes')


if __name__=='__main__':
    build(Path(sys.argv[1]))
