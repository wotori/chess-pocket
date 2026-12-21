#include <M5Cardputer.h>
#include <algorithm>
#include "sync.h"
#include "favorites.h"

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
    return folders ? card::size+2 : inFavorites() ? favorites::count : collection ? card::count : total;
}

const Game &current() {
    return (cloud || collection) ? card::game : games[selected];
}

void menu() {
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
        if (folders && i==favFolder()) title = "* Favorites";
        else if (inFavorites()) title = favorites::list[i].title;
        else if (folders) title = i ? card::files[i-1].c_str() : "Classics (built-in)";
        else if (!collection) title = games[i].title;
        else title = card::read(i,entry) ? entry.title : "SD read error";
        label(6,y,title,1,selected==i ? bg : WHITE);
    }
    if (failed) label(6,125,"SD error - check card and restart",1,gold);
    else if (jump) {
        snprintf(buf,sizeof buf,"Go to #%d   Enter jump   M cancel",jump);
        label(6,125,buf,1,gold);
    } else label(6,125,folders ? "W/S select   Enter open   P profile" :
        "M books  A/D page  B blind  V favorites",1,muted);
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
        label(6,61,"Y  Continue from website");
        label(6,77,"F  Forget profile and WiFi");
        label(6,93,"M  Library");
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
        label(x, 5, blind ? g.title : cloud ? "ONLINE" : "CLASSICS", 1, mint);
        const bool saved=favorites::find(favorites::identity(g))>=0;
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
            study::token.clear();study::ssid.clear();study::password.clear();
            WiFi.disconnect(true);
            panel=Profile;
        }else if(k=='m')panel=Profile;
        return;
    }
    if(panel==Profile) {
        input.clear();
        if(k=='m'||k=='`')panel=Closed;
        if(k=='w')panel=Network;
        if(k=='p')panel=PairCode;
        if(k=='f')panel=Forget;
        if(k=='y') {
            waitScreen();
            const auto err=study::pull();
            if(err)message=err;
            else{
                cloud=true;library=false;blind=false;running=false;
                ply=study::original;panel=Closed;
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
            panel=Profile;message=err?err:"Paired. Press Y to continue";
        }
        input.clear();
    }else if(k>=32&&k<=126&&input.length()<(panel==Network?32:panel==Password?64:16))input+=k;
}

void key(char k) {
    if(panel!=Closed){accountKey(k);draw();return;}
    if(library&&(k=='p'||k=='y')){
        jump=0;message="";panel=Profile;
        if(k=='y')accountKey(k);
        draw();return;
    }
    if(cloud&&(k=='m'||k=='`')){finishCloud();draw();return;}

    favError=nullptr;
    if (!library && k=='f') {
        favError=favorites::toggle(current());
        if (!favError && inFavorites() && !cloud) {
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
                selected = collection;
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
                if (selected && selected!=favFolder() && !card::open(selected-1)) failed = true;
                else {
                    collection = selected;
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
        if (k=='m' || k=='`') library = true;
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
    favorites::begin();
    study::begin();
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
        else if (state.del && panel!=Closed) key('\b');
        else if (state.space) key(' ');
        else if (!state.word.empty()) key(state.word.front());
    }
    if (running && millis()-last >= 2500) {
        last = millis();
        if (++ply == current().count) running = false;
        draw();
    }
    delay(8);
}
