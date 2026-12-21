#pragma once
#include "catalog.h"
#include "favorites.h"
#include "sync.h"

namespace replica {
int game=0;
uint32_t nextAttempt=0;
const char *status="";
bool paired(){return study::token.length() && study::owner.length()==36;}
bool validOwner(const String &s){
    if(s.length()!=36)return false;
    for(char c:s)if(c!='-'&&!isxdigit(c))return false;
    return true;
}
void selectProfile(){
    favorites::directory=paired() && validOwner(study::owner)?"/cp-"+study::owner:"/cp-favorites";
    favorites::begin();
    game=0;
    nextAttempt=millis()+8000;
    status="";
}
String job(char kind,int id){
    return favorites::directory+"/"+String(kind)+String(id)+".job";
}
// A pending file holds the desired state, never a toggle. Retries are idempotent.
bool enqueue(char kind,int id,int value){
    if(!paired()||id<1||id>catalog::size)return true;
    if(!SD.exists(favorites::directory)&&!SD.mkdir(favorites::directory))return false;
    String name=job(kind,id);
    if(kind=='p'&&SD.exists(name)){
        File prior=SD.open(name);
        value=max(value,(int)prior.parseInt());
    }
    File f=SD.open(name+".tmp",FILE_WRITE);
    if(!f || !f.println(value))return false;
    f.close();
    if(SD.exists(name)&&!SD.remove(name))return false;
    if(!SD.rename(name+".tmp",name))return false;
    status="Pending";
    nextAttempt=millis()+3000;
    return true;
}

const char *upload(int id,int ply){
    if(!catalog::load(id))return "Check SD catalog";
    const Game &g=card::game;
    if(ply<0 || ply>g.count)return "Invalid queued move";
    size_t bytes=g.count*16+1,written=0;
    std::unique_ptr<unsigned char[]> encoded(new unsigned char[bytes]);
    if(mbedtls_base64_encode(encoded.get(),bytes,&written,(uint8_t*)card::raw,g.count*12))return "Encoding error";
    JsonDocument body,response;
    body["game"]=id;
    body["ply"]=ply;
    body["total"]=g.count;
    body["title"]=g.title;
    body["result"]=g.result;
    body["moves"]=(const char*)encoded.get();
    String payload;
    serializeJson(body,payload);
    return study::request("catalog",response,payload);
}

const char *flush(bool &changed){
    if(!SD.exists(favorites::directory))return nullptr;
    for(;;){
        File dir=SD.open(favorites::directory);
        if(!dir)return "SD unavailable";
        String name;
        while(File f=dir.openNextFile()){
            String n=f.name();
            if(n.endsWith(".job") && (n[0]=='p'||n[0]=='f')){name=n;break;}
        }
        dir.close();
        if(!name.length())return nullptr;
        int id=name.substring(1).toInt();
        String file=job(name[0],id);
        if(id<1||id>catalog::size||!file.endsWith("/"+name))return "Invalid queue";
        File f=SD.open(file);
        if(!f)return "Queue read failed";
        int value=f.parseInt();
        f.close();
        if(name[0]=='p'){
            if(auto err=upload(id,value))return err;
        }else{
            JsonDocument response;
            String body=String("{\"game\":")+id+",\"active\":"+(value?"true":"false")+"}";
            if(auto err=study::request("favorites",response,body))return err;
        }
        changed=true;
        if(!SD.remove(file))return "Queue write failed";
    }
}

const char *sync(){
    if(!study::token.length())return "Pair first";
    if(!SD.cardType())return "Insert SD";
    JsonDocument data;
    if(auto err=study::request("favorites",data))return err;
    String owner=data["owner"]|"";
    if(!validOwner(owner))return "Invalid profile";
    if(study::owner!=owner){
        study::owner=owner;
        study::prefs.putString("owner",owner);
        selectProfile();
    }
    bool changed=false;
    if(auto err=flush(changed))return err;
    if(changed){
        data.clear();
        if(auto err=study::request("favorites",data))return err;
    }
    if(owner!=(data["owner"]|"")||!data["favorites"].is<JsonArray>())return "Invalid profile";
    auto ids=data["favorites"].as<JsonArray>();
    for(int id:ids)if(id<1||id>catalog::size)return "Update SD catalog";
    for(int i=favorites::count-1;i>=0;--i){
        auto id=favorites::list[i].id;
        if(id>catalog::size)continue;
        bool keep=false;
        for(int remote:ids)if(remote==id)keep=true;
        if(!keep){
            if(!favorites::load(i))return "SD read error";
            if(auto err=favorites::toggle(card::game,id))return err;
        }
    }
    for(int id:ids){
        if(favorites::find(id)>=0)continue;
        if(!catalog::load(id))return "Check SD catalog";
        if(auto err=favorites::toggle(card::game,id))return err;
    }
    return nullptr;
}
}
