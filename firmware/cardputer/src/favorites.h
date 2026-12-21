#pragma once
#include "card.h"

// Each favorite is an independent snapshot, including games pulled over Wi-Fi.
namespace favorites {
struct Header {
    char magic[4], title[40], result[9];
    uint16_t count;
};
constexpr int limit = 256;
struct Item { uint64_t id; char title[40]; };
Item list[limit];
int count = 0;

uint64_t identity(const Game &g) {
    uint64_t hash = 14695981039346656037ULL;
    auto add = [&](uint8_t b) { hash = (hash ^ b) * 1099511628211ULL; };
    for (auto p=g.title; *p; ++p) add(*p);
    for (int i=0; i<g.count; ++i) {
        const auto &m=g.moves[i];
        add(m.from); add(m.to); add(m.promotion);
    }
    return hash;
}

int find(uint64_t id) {
    for (int i=0; i<count; ++i) if (list[i].id==id) return i;
    return -1;
}

String path(uint64_t id) {
    char name[48];
    snprintf(name,sizeof name,"/cp-favorites/%016llx.fav",(unsigned long long)id);
    return name;
}

bool header(File &f, Header &h) {
    return f && f.read((uint8_t*)&h,sizeof h)==sizeof h &&
        !memcmp(h.magic,"CPF1",4) && !h.title[39] && !h.result[8] &&
        h.count && h.count<=512 && f.size()==sizeof h+h.count*sizeof(card::Move);
}

void remember(uint64_t id, const char *title) {
    list[count].id=id;
    strlcpy(list[count++].title,title,40);
}

void begin() {
    if (!SD.cardType() || !SD.exists("/cp-favorites")) return;
    File dir=SD.open("/cp-favorites");
    while (dir && count<limit) {
        File f=dir.openNextFile();
        if (!f) break;
        String name=f.name();
        Header h;
        uint64_t id=strtoull(name.c_str(),nullptr,16);
        if (name.length()==20 && path(id).endsWith(name) && header(f,h)) remember(id,h.title);
    }
}

bool load(int index) {
    static Header h;
    File f=SD.open(path(list[index].id));
    if (!header(f,h)) return false;
    size_t bytes=h.count*sizeof(card::Move);
    return f.read((uint8_t*)card::raw,bytes)==bytes &&
        card::decode(h.title,h.result,h.count) && identity(card::game)==list[index].id;
}

const char *toggle(const Game &g) {
    if (!SD.cardType()) return "Insert SD";
    uint64_t id=identity(g);
    String name=path(id);
    int index=find(id);
    if (index>=0) {
        if (!SD.remove(name)) return "SD error";
        for (int i=index+1;i<count;++i) list[i-1]=list[i];
        --count;
        return nullptr;
    }
    if (count>=limit) return "Full (256)";
    if (!SD.exists("/cp-favorites") && !SD.mkdir("/cp-favorites")) return "SD error";
    if (SD.exists(name)) return "File exists";
    String tmp=name+".tmp";
    File f=SD.open(tmp,FILE_WRITE);
    if (!f) return "SD error";
    Header h={{'C','P','F','1'}};
    strlcpy(h.title,g.title,sizeof h.title);
    strlcpy(h.result,g.result,sizeof h.result);
    h.count=g.count;
    bool ok=f.write((uint8_t*)&h,sizeof h)==sizeof h;
    for (int i=0;ok && i<g.count;++i) {
        const auto &s=g.moves[i];
        card::Move m={{},s.from,s.to,s.promotion};
        strlcpy(m.san,s.san,sizeof m.san);
        ok=f.write((uint8_t*)&m,sizeof m)==sizeof m;
    }
    f.close();
    if (!ok || !SD.rename(tmp,name)) return "SD error";
    remember(id,h.title);
    return nullptr;
}
}
