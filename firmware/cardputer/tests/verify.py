"""Compare firmware replay with python-chess after every move."""
from pathlib import Path
import subprocess
import tempfile
import chess

with tempfile.TemporaryDirectory() as tmp:
    exe = Path(tmp) / 'verify'
    subprocess.run(['c++', '-std=c++11', '-I', str(Path(__file__).resolve().parents[1] / 'src'),
                    '-x', 'c++', '-', '-o', exe], check=True, text=True, input='''
#include <cstdio>
#include "position.h"
int main() {
    for (auto &game : games) {
        Position p;
        puts("start");
        for (int i=0; i<game.count; ++i) {
            p.play(game.moves[i]);
            printf("%s:%s\\n", game.moves[i].san, p.squares);
        }
    }
}
''')
    count = 0
    for line in subprocess.check_output([exe], text=True).splitlines():
        if line == 'start':
            board = chess.Board()
            continue
        san, squares = line.split(':')
        board.push_san(san)
        expected = ''.join(str(board.piece_at(i) or ' ') for i in chess.SQUARES)
        assert squares == expected, (board.fen(), san)
        count += 1
    print(count, 'positions verified')
