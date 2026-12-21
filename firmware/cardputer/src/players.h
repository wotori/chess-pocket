#pragma once
#include <vector>
#include "catalog.h"

namespace players {
struct Player {char name[32]; uint32_t offset,count;};
struct Match {uint32_t position; uint16_t opponent,year;};
static_assert(sizeof(Player)==40 && sizeof(Match)==8,"CPP1 layout");
File indexFile;
int total=0,first=0,count=0,cursor=0,savedCursor=0;
bool active=false,matches=false,error=false;
String query,previous;
Player player;
std::vector<uint16_t> filtered;
bool readAt(uint32_t offset,void *out,size_t bytes){
    return indexFile.seek(offset)&&indexFile.read((uint8_t*)out,bytes)==bytes;
}
bool get(int i,Player &p){
    return i>=0 && i<total && readAt(8+i*40,&p,40) && !p.name[31] &&
        p.count<=11000 && p.offset<=indexFile.size() && p.count*8<=indexFile.size()-p.offset;
}
int bound(const String &prefix){
    int a=0,b=total;
    while(a<b){
        int mid=(a+b)/2;
        Player p;
        if(!get(mid,p)){error=true;return 0;}
        if(strcasecmp(p.name,prefix.c_str())<0)a=mid+1;
        else b=mid;
    }
    return a;
}
bool matchAt(int i,Match &m){
    return i>=0 && i<(int)filtered.size() && readAt(player.offset+8*filtered[i],&m,8)
        && (m.position&0x7fffffff)<catalog::size && m.opponent<total;
}
void filter(){
    cursor=0;count=0;error=false;
    String name,year;
    for(char c:query){
        if(isdigit(c))year+=c;
        else name+=c;
    }
    name.trim();
    first=bound(name);
    int end=bound(name+"~");
    if(!matches){count=end-first;return;}
    filtered.clear();
    filtered.reserve(player.count);
    Match batch[128];
    if(!indexFile.seek(player.offset)){error=true;return;}
    for(int i=0;i<(int)player.count;i+=128){
        int n=min(128,(int)player.count-i);
        if(indexFile.read((uint8_t*)batch,n*8)!=n*8){error=true;return;}
        for(int j=0;j<n;++j){
            const auto &m=batch[j];
            if(m.opponent>=first && m.opponent<end &&
               (!year.length() || String(m.year).startsWith(year)))filtered.push_back(i+j);
        }
    }
    count=filtered.size();
}
void begin(){
    active=true;matches=false;query="";count=cursor=total=0;
    indexFile=SD.open("/chess/CPPlayers.idx");
    uint32_t header[2];
    error=!indexFile || !readAt(0,header,8) || memcmp(header,"CPP1",4) || header[1]!=8555;
    if(error)return;
    count=total=header[1];first=0;
}
void close(){
    active=false;
    indexFile.close();
    std::vector<uint16_t>().swap(filtered);
}
// Returns a stable catalog ID only when Enter opens a verified game.
int key(char k){
    if(k=='`'||k==27){
        if(!matches){close();return 0;}
        matches=false;query=previous;filter();cursor=savedCursor;
        return 0;
    }
    if(!total)return 0;
    if(k==KEY_ENTER && count){
        if(!matches){
            if(!get(first+cursor,player)){error=true;return 0;}
            previous=query;savedCursor=cursor;matches=true;query="";filter();
        }else{
            Match m;
            if(matchAt(cursor,m)){
                int pos=m.position&0x7fffffff;
                int id=(uint32_t)catalog::records[pos];
                if(catalog::load(id))return id;
            }
            error=true;
        }
    }else if(k==';'||k=='.'||k==','||k=='/'){
        int delta=k==';'?-1:k=='.'?1:k==','?-6:6;
        cursor=max(0,min(count-1,cursor+delta));
    }else if(k=='\b'){
        if(query.length()){query.remove(query.length()-1);filter();}
        else return key('`');
    }else if(query.length()<30 && (isalpha(k)||k==' '||k=='-'||k==39||(matches&&isdigit(k)))){
        query+=k;filter();
    }
    return 0;
}
}
