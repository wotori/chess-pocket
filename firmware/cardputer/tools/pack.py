"""Pack standard chess PGN or zipped PGN files for Cardputer."""
import argparse
import io
import struct
import unicodedata
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import chess.pgn

RESULTS = ['1-0', '0-1', '1/2-1/2', '*']


def source(path):
    if path.suffix.lower() == '.zip':
        with zipfile.ZipFile(path) as z:
            for name in z.namelist():
                if name.lower().endswith('.pgn'):
                    yield z.read(name)
    else:
        yield path.read_bytes()


def encode(game):
    b = game.board()
    if game.errors or type(b) is not chess.Board or b.chess960 or b != chess.Board():
        return
    moves = bytearray()
    for m in game.mainline_moves():
        if not m or not b.is_legal(m):
            return
        san = b.san(m).encode()
        promo = chess.Piece(m.promotion, b.turn).symbol().encode() if m.promotion else b'\0'
        moves.extend(struct.pack('<9sBBc', san, m.from_square, m.to_square, promo))
        b.push(m)
    if not 4 <= b.ply() <= 512:
        return
    h = game.headers
    result = h.get('Result', '*')
    if result not in RESULTS or (b.is_game_over() and b.result() != result):
        return
    names = [h.get(side, '?').split(',')[0][:14] for side in ('White', 'Black')]
    title = f"{h.get('Date','????')[:4]} {names[0]} - {names[1]}"
    title = unicodedata.normalize('NFKD', title).encode('ascii', 'ignore')
    return title, RESULTS.index(result), moves


def pack(args):
    path, folder = args
    records = []
    skipped = 0
    for data in source(path):
        try:
            text = data.decode('utf-8-sig')
        except UnicodeDecodeError:
            text = data.decode('latin1')
        f = io.StringIO(text)
        while (game := chess.pgn.read_game(f)) is not None:
            record = encode(game)
            if record:
                records.append(record)
            else:
                skipped += 1
    if not 1 <= len(records) <= 65535:
        raise ValueError(f'{path}: expected 1..65535 playable games')
    records.sort(key=lambda item: item[0][:4], reverse=True)
    offset = 8 + 48 * len(records)
    with (folder / (path.stem + '.cgb')).open('wb') as out:
        out.write(struct.pack('<4sI', b'CGB1', len(records)))
        for title, result, moves in records:
            out.write(struct.pack('<40sIHBx', title, offset, len(moves)//12, result))
            offset += len(moves)
        for _, _, moves in records:
            out.write(moves)
    print(path.stem, len(records), skipped, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('files', nargs='+', type=Path)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    names = [p.stem.lower() for p in args.files]
    if len(set(names)) != len(names) or any(len(n.encode()) > 30 for n in names):
        parser.error('Use unique names up to 30 bytes')
    with ProcessPoolExecutor(max_workers=6) as pool:
        list(pool.map(pack, [(p, args.folder) for p in args.files]))
