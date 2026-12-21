"""Check packed files and count distinct main lines across collections."""
from pathlib import Path
import struct
import sys

lines = set()
total = plies = 0
files = sorted(Path(sys.argv[1]).glob('*.cgb'))
assert 0 < len(files) <= 64
for path in files:
    data = path.read_bytes()
    magic, count = struct.unpack_from('<4sI', data)
    assert magic == b'CGB1' and 1 <= count <= 65535
    cursor = 8 + count*48
    for i in range(count):
        title, offset, length, result = struct.unpack_from('<40sIHBx', data, 8+i*48)
        assert not title[-1] and cursor == offset and 4 <= length <= 512 and result < 4
        cursor += length*12
        moves = data[offset:cursor]
        assert len(moves) == length*12 and not any(moves[8::12])
        assert max(moves[9::12]) < 64 and max(moves[10::12]) < 64
        assert set(moves[11::12]) <= set(b'\0QRBNqrbn')
        lines.add(moves)
        plies += length
    assert cursor == len(data)
    print(path.stem, count)
    total += count
print(f'{len(files)} collections, {total} games, {len(lines)} distinct lines, {plies} plies')
