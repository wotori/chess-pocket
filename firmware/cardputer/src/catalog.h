#pragma once
#include "card.h"
#include <esp_rom_crc.h>

namespace catalog {
#include "catalog.inc"
constexpr int size=sizeof(records)/sizeof(*records);
uint32_t checksum() {
    uint32_t value=0;
    for(int i=0;i<card::game.count;i++){
        if(i)value=esp_rom_crc32_le(value,(const uint8_t*)" ",1);
        const char *s=card::game.moves[i].san;
        value=esp_rom_crc32_le(value,(const uint8_t*)s,strlen(s));
    }
    return value;
}

int identify(int book,int row) {
    const String &name=card::files[book];
    if(!name.startsWith("CP") || name[4]!='-' || row<0 || row>=2500)return 0;
    int index=(name.substring(2,4).toInt()-1)*2500+row;
    if(index<0 || index>=size || (records[index]>>32)!=checksum())return 0;
    return (uint32_t)records[index];
}

bool load(int id) {
    if(id<=0 || id>size)return false;
    int index=0;
    while(index<size && (uint32_t)records[index]!=(uint32_t)id)++index;
    if(index==size)return false;
    char prefix[8];
    snprintf(prefix,sizeof prefix,"CP%02d-",index/2500+1);
    for(int i=0;i<card::size;++i){
        if(card::files[i].startsWith(prefix) && card::open(i) && card::load(index%2500)
           && identify(i,index%2500)==id)return true;
    }
    return false;
}
}
