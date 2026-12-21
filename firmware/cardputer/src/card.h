#pragma once
#include <SD.h>
#include <SPI.h>
#include "position.h"

namespace card {
constexpr int capacity = 64;
String files[capacity];
int size = 0;
File book;
int count = 0;
Game game;
struct Entry {
    char title[40];
    uint32_t offset;
    uint16_t length;
    uint8_t result, reserved;
};
struct Move {
    char san[9];
    uint8_t from, to;
    char promotion;
};
static_assert(sizeof(Entry)==48 && sizeof(Move)==12, "CGB1 layout");

void begin() {
    SPI.begin(40,39,14,12);
    // Some cards need more time after a warm reset.
    if (!SD.begin(12,SPI,16000000)) {
        SD.end();
        SPI.end();
        delay(350);
        SPI.begin(40,39,14,12);
        if (!SD.begin(12,SPI,4000000)) return;
    }
    File folder = SD.open("/chess");
    if (!folder || !folder.isDirectory()) return;
    while (size < capacity) {
        File file = folder.openNextFile();
        if (!file) break;
        String name = file.name();
        if (!file.isDirectory() && name.endsWith(".cgb") && name.length() <= 34 && !name.startsWith(".")) {
            name.remove(name.length()-4);
            files[size++] = name;
        }
    }
    std::sort(files,files+size);
}

bool open(int i) {
    book.close();
    book = SD.open(("/chess/" + files[i] + ".cgb").c_str());
    uint32_t header[2];
    if (!book || book.read((uint8_t*)header,8)!=8 || memcmp(header,"CGB1",4)
        || !header[1] || header[1]>65535 || book.size()<8+48*header[1]) return false;
    count = header[1];
    return true;
}

bool read(int i, Entry &e) {
    return i>=0 && i<count && book.seek(8+48*i)
        && book.read((uint8_t*)&e,sizeof e)==sizeof e && !e.title[39]
        && e.result<4 && e.length>0 && e.length<=512
        && e.offset>=8+48*count && e.offset<=book.size()
        && book.size()-e.offset>=12*e.length;
}

static Move raw[512];
static Step steps[512];
bool decode(const char *title,const char *result,int countMoves) {
    for (int j=0; j<countMoves; ++j) {
        const auto &m = raw[j];
        if (m.san[8] || m.from>=64 || m.to>=64 || !strchr("QRBNqrbn",m.promotion)) return false;
        steps[j] = {m.san,m.from,m.to,m.promotion};
    }
    game = {title,result,steps,countMoves};
    return true;
}

bool load(int i) {
    static Entry e;
    static const char *results[] = {"1-0","0-1","1/2-1/2","*"};
    if (!read(i,e) || !book.seek(e.offset)) return false;
    size_t bytes = sizeof(Move)*e.length;
    if (book.read((uint8_t*)raw,bytes)!=bytes) return false;
    return decode(e.title,results[e.result],e.length);
}
}
