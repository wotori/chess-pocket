#include <M5Cardputer.h>
#include <algorithm>
#include "sync.h"
#include "replica.h"
#include "players.h"

namespace {
M5Canvas canvas(&M5Cardputer.Display);
lgfx::LGFXBase *screen;
constexpr int total = sizeof(games) / sizeof(Game);
constexpr uint16_t bg = 0x10e4, mint = 0x76f7, muted = 0xadd7, gold = 0xfda6;
int selected = 0, ply = 0;
bool library = true, blind = false, running = false;
uint32_t last = 0;

void label(int x, int y, const char *s, int size = 1, uint16_t color = WHITE) {
    screen->setTextSize(size);
    screen->setTextColor(color);
    screen->drawString(s, x, y);
}

bool cloud=false;
enum Panel {Closed, Profile, Network, Password, PairCode, Unsaved, Forget};
Panel panel=Closed;
String input, network;
const char *message="";
bool folders = false, failed = false;
int collection = 0, jump = 0;

const char *favError=nullptr;
int favFolder() { return card::size+1; }
bool inFavorites() { return !folders && collection==favFolder(); }

int items() {
    return folders ? card::size+3 : inFavorites() ? favorites::count : collection ? card::count : total;
}

const Game &current() {
    return (cloud || players::active || collection) ? card::game : games[selected];
}

void playerMenu(){
    using namespace players;
    char line[64];
    snprintf(line,sizeof line,"%.21s  %d/%d",matches?player.name:"PLAYERS",count?cursor+1:0,count);
    label(5,4,line,1,mint);
    label(5,17,query.length()?query.c_str():choosingYear?"Year or opponent":matches?"Type opponent":"Type surname (A-Z)",1,gold);
    int start=max(0,min(cursor-2,count-6));
    for(int i=start;i<min(count,start+6);++i){
        Player p;
        Match m;
        if(choosingYear){
            const auto &season=years[i];
            if(season.year>0)snprintf(line,sizeof line,"%4u                 %5u games",season.year,season.length);
            else snprintf(line,sizeof line,"%-20s %5u games",season.year<0?"All years":"Undated",season.length);
        }else if(matches){
            if(!matchAt(i,m)||!get(m.opponent,p)){error=true;break;}
            snprintf(line,sizeof line,"%4d %c vs %.26s",m.year,m.position>>31?'B':'W',p.name);
        }else{
            if(!get(playerRow(i),p)){error=true;break;}
            snprintf(line,sizeof line,"%-28.28s %5u",p.name,p.count);
        }
        int y=32+(i-start)*14;
        if(i==cursor)screen->fillRoundRect(2,y-2,236,13,3,mint);
        label(5,y,line,1,i==cursor?bg:WHITE);
    }
    if(error)label(5,40,"Check CPPlayers.idx and books",1,gold);
    else if(!count)label(5,40,"No matches. Del to edit",1,muted);
    label(5,122,"; . move  , / page  Del edit  ` back",1,muted);
}

void menu() {
    if(players::active){playerMenu();return;}
    const char *name = folders ? "LIBRARY" : inFavorites() ? "FAVORITES" : collection ? card::files[collection-1].c_str() : "CLASSICS";
    label(5, 6, name, strlen(name)>10 ? 1 : 2, mint);
    char buf[48];
    snprintf(buf,sizeof buf,"%d/%d",selected+1,items());
    if (folders) snprintf(buf,sizeof buf,"V Favs %d",favorites::count);
    label(169,9,buf);
    if (!items()) {
        label(8,52,"No favorites yet",2,mint);
        label(8,88,"Press F while viewing a game");
        label(8,120,"M library");
        return;
    }
    int first = max(0,min(max(selected-3,0),items()-7));
    for (int i=first; i<min(first+7,items()); ++i) {
        int y = 25 + (i-first)*14;
        if (selected == i) screen->fillRoundRect(2, y-3, 236, 13, 3, mint);
        card::Entry entry;
        const char *title;
        if (folders && i==0) title = "Players (N)";
        else if (folders && i==1) title = "* Favorites (V)";
        else if (inFavorites()) title = favorites::list[i].title;
        else if (folders) title = i==2 ? "Classics (built-in)" : card::files[i-3].c_str();
        else if (!collection) title = games[i].title;
        else title = card::read(i,entry) ? entry.title : "SD read error";
        label(6,y,title,1,selected==i ? bg : WHITE);
    }
    if (failed) label(6,125,"SD error - check card and restart",1,gold);
    else if (jump) {
        snprintf(buf,sizeof buf,"Go to #%d   Enter jump   M cancel",jump);
        label(6,125,buf,1,gold);
    } else label(6,125,folders ? "N Players   V Favorites   P Profile" :
        "N Players  M books  V favs  U sync",1,muted);
}

// 9 x 11 silhouettes, ordered K Q R B N P
constexpr uint16_t icons[][11] = {
    {16,56,16,198,511,511,254,124,124,254,511},
    {146,0,273,443,511,254,124,56,124,254,511},
    {455,455,511,254,124,124,124,124,124,254,511},
    {16,56,116,238,222,254,124,56,124,254,511},
    {68,124,254,222,510,478,284,60,124,254,511},
    {0,16,56,124,124,56,56,56,124,254,254}
};

void board(const Game &g) {
    Position pos;
    for (int i=0; i<ply; ++i) pos.play(g.moves[i]);
    const char *order = "KQRBNP";
    for (int i=0; i<64; ++i) {
        int x = 1+16*(i%8), y = 3+16*(7-i/8);
        uint16_t tile = (i%8+i/8)%2 ? 0xbeb9 : 0x5491;
        if (ply && i == g.moves[ply-1].from) tile = 0xeecf;
        if (ply && i == g.moves[ply-1].to) tile = gold;
        screen->fillRect(x,y,16,16,tile);
        char p = pos.squares[i];
        if (p == ' ') continue;
        auto &mask = icons[strchr(order, toupper(p))-order];
        for (int pass=0; pass<2; ++pass)
            for (int r=0; r<11; ++r)
                for (int c=0; c<9; ++c)
                    if (mask[r] & (256>>c)) {
                        if (!pass) screen->fillRect(x+c+2,y+r+1,3,3,bg);
                        else screen->drawPixel(x+c+3,y+r+2,isupper(p) ? WHITE : bg);
                    }
    }
}

void profile() {
    label(6,5,"Chess Pocket",2,mint);
    if(panel==Profile) {
        label(6,31,study::token.length()?"Paired":"Not paired",1,gold);
        label(6,45,"W  WiFi setup     P  Enter web code");
        label(6,61,"Y  Last game    U  Sync");
        label(6,77,"F  Forget profile and WiFi");
        label(6,93,"M  Library");
        label(6,105,replica::status,1,gold);
    } else if(panel==Unsaved) {
        label(6,38,"Online position was not saved",1,gold);
        label(6,58,"Y retry   M return to board");
        label(6,78,"X discard local changes");
    } else if(panel==Forget) {
        label(6,40,"Remove this profile and WiFi?");
        label(6,65,"Y confirm   M cancel");
    } else {
        label(6,35,panel==Network?"WiFi name":panel==Password?"WiFi password":"16-character code from website");
        String shown=input;
        if(panel==Password)for(size_t i=0;i<shown.length();i++)shown.setCharAt(i,'*');
        label(6,60,shown.substring(shown.length()>36?shown.length()-36:0).c_str(),1,gold);
        label(6,93,"Enter accept   Esc cancel");
    }
    label(6,117,message,1,gold);
}

void draw() {
    screen->fillScreen(bg);
    if(panel!=Closed)profile();
    else if (library) menu();
    else {
        const Game &g = current();
        int x = blind ? 8 : 136, width = 236-x;
        if (!blind) board(g);
        char buf[48];
        label(x, 5, blind ? g.title : cloud ? "ONLINE" : players::active ? "PLAYERS" : "CLASSICS", 1, mint);
        const bool saved=favorites::find(replica::game?replica::game:favorites::identity(g))>=0;
        label(blind ? 158 : x,blind ? 47 : 84,favError ? favError : saved ? "F * Saved" : "F + Favorite",1,gold);
        bool end = ply == g.count;
        snprintf(buf,sizeof buf,"%s  %d/%d",end ? g.result : running ? "PLAY" : "STEP",ply,g.count);
        label(x, 20, buf);
        screen->fillRect(x,33,width,4,0x324a);
        screen->fillRect(x,33,width*ply/g.count,4,mint);
        if (ply) snprintf(buf,sizeof buf,"%d%s %s",(ply+1)/2,ply%2 ? "." : "...",ply%2 ? "White" : "Black");
        label(x,46,ply ? buf : "Initial position",1,muted);
        const char *san = ply ? g.moves[ply-1].san : "Start";
        label(x,61,san,blind ? 4 : 2,gold);
        label(x,96,"A/D  back/next");
        label(x,109,"Space play/pause");
        label(x,122,blind ? "B board  M menu" : "B blind  M menu");
    }
    if (screen == &canvas) canvas.pushSprite(0,0);
}

void waitScreen() {
    screen->fillScreen(bg);
    label(16,54,"Connecting...",2,mint);
    if(screen==&canvas)canvas.pushSprite(0,0);
}

void syncProfile(){
    waitScreen();
    const char *err=replica::sync();
    replica::status=err?err:"Synced";
    replica::nextAttempt=millis()+120000;
    if(!folders && collection && !inFavorites())failed=!card::open(collection-1);
    selected=max(0,min(selected,items()-1));
    jump=0;
    draw();
}

void finishCloud() {
    running=false;
    if(ply!=study::original)waitScreen();
    const char *err=study::push(ply);
    if(err){message=err;panel=Unsaved;}
    else {panel=Closed;cloud=false;library=true;}
}

void accountKey(char k) {
    if(panel==Unsaved) {
        if(k=='y')finishCloud();
        if(k=='m')panel=Closed;
        if(k=='x'){panel=Closed;cloud=false;library=true;}
        return;
    }
    message="";
    if(panel==Forget){
        if(k=='y'){
            study::prefs.clear();
            study::token.clear();study::owner.clear();replica::selectProfile();selected=jump=0;study::ssid.clear();study::password.clear();
            WiFi.disconnect(true);
            panel=Profile;
        }else if(k=='m')panel=Profile;
        return;
    }
    if(panel==Profile) {
        input.clear();
        if(k=='m'||k=='`')panel=Closed;
        if(k=='u'){syncProfile();return;}
        if(k=='w')panel=Network;
        if(k=='p')panel=PairCode;
        if(k=='f')panel=Forget;
        if(k=='y') {
            waitScreen();
            const auto err=study::pull();
            if(err)message=err;
            else{
                cloud=true;library=false;blind=false;running=false;
                replica::game=replica::paired()?study::id:0;ply=study::original;panel=Closed;
            }
        }
        return;
    }
    if(k=='`'){input.clear();panel=Profile;return;}
    if(k=='\b'){if(input.length())input.remove(input.length()-1);return;}
    if(k=='\n'){
        if(panel==Network){
            if(!input.length())return;
            network=input;panel=Password;
        }else if(panel==Password){
            WiFi.disconnect(true);
            study::ssid=network;study::password=input;
            study::prefs.putString("ssid",network);
            study::prefs.putString("pass",input);
            panel=Profile;message="WiFi saved";
        }else{
            waitScreen();
            const char *err=study::pair(input);
            panel=Profile;message=err?err:"Paired. U sync, Y continue";
            if(!err){replica::selectProfile();selected=jump=0;}
        }
        input.clear();
    }else if(k>=32&&k<=126&&input.length()<(panel==Network?32:panel==Password?64:16))input+=k;
}

void key(char k) {
    if(panel!=Closed){accountKey(k);draw();return;}
    if(library && players::active){
        last=millis();
        int id=players::key(k);
        if(id){
            library=blind=running=false;
            ply=0;favError=nullptr;
            replica::game=replica::paired()?id:0;
        }else if(!players::active && !folders && collection && !inFavorites())failed=!card::open(collection-1);
        draw();return;
    }
    if(library && k=='n'){players::begin();jump=0;draw();return;}
    if(library&&k=='u'){panel=Profile;message="";syncProfile();return;}
    if(library&&(k=='p'||k=='y')){
        jump=0;message="";panel=Profile;
        if(k=='y')accountKey(k);
        draw();return;
    }
    if(cloud&&(k=='m'||k=='`')){finishCloud();draw();return;}

    favError=nullptr;
    if (!library && k=='f') {
        favError=favorites::toggle(current(),replica::game);
        if(!favError && replica::game && !replica::enqueue('f',replica::game,favorites::find(replica::game)>=0)){
            favorites::toggle(current(),replica::game);
            favError="Queue failed";
        }
        if (!favError && inFavorites() && !players::active && !cloud) {
            if(ply)replica::enqueue('p',replica::game,ply);
            running=false;
            library=true;
            selected=max(0,min(selected,favorites::count-1));
        }
        draw();
        return;
    }
    if (library && k=='v') {
        collection=favFolder();
        folders=failed=false;
        selected=jump=0;
        draw();
        return;
    }
    last = millis();
    if (library) {
        failed = false;
        int n = items();
        if (!n && k!='m') return;
        if (k>='0' && k<='9') jump = min(n,jump*10+k-'0');
        else if (jump && k==KEY_ENTER) {
            selected = jump-1;
            jump = 0;
        } else if (k=='m') {
            if (jump) jump = 0;
            else if (!folders) {
                selected = inFavorites()?1:collection+2;
                folders = true;
            }
        } else if (k=='w' || k==';') selected = (selected+n-1)%n;
        else if (k=='s' || k=='.') selected = (selected+1)%n;
        else if (k=='a') selected = max(0,selected-7);
        else if (k=='d') selected = min(n-1,selected+7);
        else if (k=='x') selected = random(n);
        else if (k==KEY_ENTER || k=='b') {
            jump = 0;
            if (folders) {
                if(!selected){players::begin();draw();return;}
                if (selected>2 && !card::open(selected-3)) failed = true;
                else {
                    collection = selected==1?favFolder():selected-2;
                    selected = 0;
                    folders = false;
                }
                draw();
                return;
            }
            if (inFavorites() ? !favorites::load(selected) : collection && !card::load(selected)) {
                failed = true;
                draw();
                return;
            }
            replica::game=0;
            if(replica::paired()){
                if(inFavorites()){
                    auto id=favorites::list[selected].id;
                    if(id<=catalog::size)replica::game=id;
                }else if(collection)replica::game=catalog::identify(collection-1,selected);
            }
            library = false;
            blind = k=='b';
            ply = 0;
        }
    } else if (k=='b') blind = !blind;
    else if (k==' ') {
        if (ply == current().count) ply = 0;
        running = !running;
    } else {
        running = false;
        if (k=='m' || k=='`') {
            if(ply && !replica::enqueue('p',replica::game,ply)){
                favError="Queue failed"; draw(); return;
            }
            library=true;
        }
        if (k=='a' || k==',') ply = max(0,ply-1);
        if (k=='d' || k=='/' || k==KEY_ENTER) ply = min(current().count,ply+1);
        if (k=='r') ply = 0;
    }
    draw();
}
}

void setup() {
    auto cfg = M5.config();
    M5Cardputer.begin(cfg,true);
    card::begin();
    study::begin();
    replica::selectProfile();
    folders = card::size > 0 || favorites::count > 0;
    Serial.begin(115200);
    Serial.printf("Chess Pocket: %d books, %d favorites\n",card::size,favorites::count);
    screen = &M5Cardputer.Display;
    if (canvas.createSprite(240,135)) screen = &canvas;
    draw();
}

void loop() {
    M5Cardputer.update();
    auto &kb = M5Cardputer.Keyboard;
    if (kb.isChange() && kb.isPressed()) {
        auto &state = kb.keysState();
        if (state.enter) key(panel!=Closed?'\n':KEY_ENTER);
        else if (state.del && (panel!=Closed || (library && players::active))) key('\b');
        else if (state.space) key(' ');
        else if (!state.word.empty()) key(state.word.front());
    }
    if (running && millis()-last >= 2500) {
        last = millis();
        if (++ply == current().count) running = false;
        draw();
    }
    if(library && !players::active && panel==Closed && replica::paired() && study::ssid.length()
        && (int32_t)(millis()-replica::nextAttempt)>=0 && millis()-last>5000){
        if(WiFi.status()==WL_CONNECTED)syncProfile();
        else{
            WiFi.persistent(false);
            WiFi.mode(WIFI_STA);
            WiFi.begin(study::ssid.c_str(),study::password.c_str());
            replica::nextAttempt=millis()+15000;
        }
    }
    delay(8);
}
