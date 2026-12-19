"""Build SQLite from a directory of PGN or zipped PGN files."""
import chess.pgn
import gzip, io, sqlite3, sys, zipfile, re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from datetime import date

def parse(path):
    if path.suffix.lower()=='.zip':
        with zipfile.ZipFile(path) as z:
            data=b'\n\n'.join(z.read(n) for n in z.namelist() if n.lower().endswith('.pgn'))
    else:
        data=path.read_bytes()
    try:
        text=data.decode('utf-8-sig')
    except UnicodeDecodeError:
        text=data.decode('latin1')
    f=io.StringIO(text)
    rows=[]
    while (g:=chess.pgn.read_game(f)) is not None:
        b=g.board()
        if g.errors or b!=chess.Board() or b.chess960: continue
        moves=[]
        for m in g.mainline_moves():
            if not m or not b.is_legal(m): break
            moves.append(b.san(m))
            b.push(m)
        else:
            h=g.headers
            if len(moves)<4 or len(moves)>512 or (b.is_game_over() and b.result()!=h['Result']): continue
            d=h.get('Date','')
            parts=[]
            for piece in d.split('.')[:3]:
                if not piece.isdigit(): break
                try: date(*(parts+[int(piece)]+[1]*(2-len(parts))))
                except ValueError: break
                parts.append(int(piece))
            stamp='-'.join(f'{v:02d}' for v in parts)
            names=[h[c].split(',')[0].strip() for c in ('White','Black')]
            rows.append((stamp,*names,h['Result'],h.get('Event','?'),h.get('Round','?'),' '.join(moves)))
    print(path.name,len(rows),flush=True)
    return rows

if __name__=='__main__':
    paths=sorted(p for p in Path(sys.argv[1]).iterdir() if p.suffix.lower() in ('.zip','.pgn'))
    db=sqlite3.connect('archive.sqlite')
    db.executescript('DROP TABLE IF EXISTS games; CREATE TABLE games(day TEXT,w TEXT,b TEXT,result TEXT,event TEXT,round TEXT,moves TEXT);')
    seen=set()
    with ProcessPoolExecutor(6) as pool:
        for rows in pool.map(parse,paths):
            for row in rows:
                key=(*row[:4],row[-1])
                if key in seen: continue
                seen.add(key)
                db.execute('INSERT INTO games VALUES(?,?,?,?,?,?,?)',row)
    db.execute('CREATE INDEX by_date ON games(day)')
    from reykjavik import enrich
    enrich(db)
    db.commit()
    print(db.execute('SELECT length(day),count(*),min(day),max(day) FROM games GROUP BY length(day)').fetchall())
    db.close()
    Path('archive.gz').write_bytes(gzip.compress(Path('archive.sqlite').read_bytes(),compresslevel=5,mtime=0))
