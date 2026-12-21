#pragma once
#include "games.h"

struct Position {
    char squares[65] = "RNBQKBNRPPPPPPPP                                pppppppprnbqkbnr";

    void play(const Step &move) {
        int a = move.from, b = move.to;
        char piece = squares[a];
        if ((piece == 'P' || piece == 'p') && a % 8 != b % 8 && squares[b] == ' ')
            squares[a / 8 * 8 + b % 8] = ' '; // en passant
        if ((piece == 'K' || piece == 'k') && (b == a + 2 || b == a - 2)) {
            int rook = b > a ? a + 3 : a - 4;
            squares[(a + b) / 2] = squares[rook];
            squares[rook] = ' ';
        }
        squares[b] = move.promotion ? move.promotion : piece;
        squares[a] = ' ';
    }
};
