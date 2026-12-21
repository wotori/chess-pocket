#pragma once
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WiFiClientSecure.h>
#include <WiFi.h>
#include <mbedtls/base64.h>
#include <ctime>
#include "card.h"

namespace study {
constexpr char origin[] = "https://chess-archive-wotori.spry-acorn-7841.chatgpt.site";
// Trust GTS Root R4, never a rotating leaf certificate.
constexpr char roots[] = R"PEM(
-----BEGIN CERTIFICATE-----
MIICCTCCAY6gAwIBAgINAgPlwGjvYxqccpBQUjAKBggqhkjOPQQDAzBHMQswCQYD
VQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIG
A1UEAxMLR1RTIFJvb3QgUjQwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAwMDAw
WjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2Vz
IExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjQwdjAQBgcqhkjOPQIBBgUrgQQAIgNi
AATzdHOnaItgrkO4NcWBMHtLSZ37wWHO5t5GvWvVYRg1rkDdc/eJkTBa6zzuhXyi
QHY7qca4R9gq55KRanPpsXI5nymfopjTX15YhmUPoYRlBtHci8nHc8iMai/lxKvR
HYqjQjBAMA4GA1UdDwEB/wQEAwIBhjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQW
BBSATNbrdP9JNqPV2Py1PsVq8JQdjDAKBggqhkjOPQQDAwNpADBmAjEA6ED/g94D
9J+uHXqnLrmvT/aDHQ4thQEd0dlq7A/Cr8deVl5c1RxYIigL9zC2L7F8AjEA8GE8
p/SgguMh1YQdc4acLa/KNJvxn7kjNuK8YAOdgLOaVsjh4rsUecrNIdSUtUlD
-----END CERTIFICATE-----
)PEM";
Preferences prefs;
String ssid,password,token,owner;
uint32_t id;
uint64_t revision;
int original;

void begin() {
    prefs.begin("chess-pocket",false);
    token=prefs.getString("token","");
    owner=prefs.getString("owner","");
    ssid=prefs.getString("ssid","");
    password=prefs.getString("pass","");
    Preferences saved;
    if (!ssid.length() && saved.begin("piano-notes",true)) {
        JsonDocument wifi;
        if (!deserializeJson(wifi,saved.getString("wifi",""))) {
            ssid=wifi["ssid"]|"";
            password=wifi["password"]|"";
        }
        saved.end();
    }
    if (!ssid.length() && saved.begin("hsk-study",true)) {
        JsonDocument wifi;
        if (!deserializeJson(wifi,saved.getString("connection",""))) {
            ssid=wifi["ssid"]|"";
            password=wifi["password"]|"";
        }
        if (!ssid.length() && !deserializeJson(wifi,saved.getString("wifi-networks",""))) {
            ssid=wifi[0]["ssid"]|"";
            password=wifi[0]["password"]|"";
        }
        saved.end();
    }
    if (!ssid.length() && saved.begin("cardputer",true)) {
        ssid=saved.getString("wifi_ssid","");
        password=saved.getString("wifi_password","");
        saved.end();
    }
}

bool connect() {
    if (WiFi.status()!=WL_CONNECTED) {
        WiFi.persistent(false);
        WiFi.mode(WIFI_STA);
        WiFi.begin(ssid.c_str(),password.c_str());
        uint32_t start=millis();
        while(WiFi.status()!=WL_CONNECTED && millis()-start<12000)delay(50);
    }
    if(WiFi.status()!=WL_CONNECTED)return false;
    if(time(nullptr)<1700000000) {
        configTime(0,0,"pool.ntp.org","time.google.com");
        uint32_t start=millis();
        while(time(nullptr)<1700000000 && millis()-start<6000)delay(50);
    }
    return time(nullptr)>=1700000000;
}

const char *request(const char *path, JsonDocument &response, const String &body="") {
    if(!ssid.length())return "Set WiFi first (W in account)";
    if(!connect())return "Check WiFi and time";
    WiFiClientSecure client;
    client.setCACert(roots);
    client.setHandshakeTimeout(10);
    HTTPClient http;
    http.useHTTP10(true);
    http.setTimeout(12000);
    if(!http.begin(client,String(origin)+"/api/device/"+path))return "HTTPS unavailable";
    if(token.length() && strcmp(path,"pair"))http.addHeader("Authorization","Bearer "+token);
    http.addHeader("Content-Type","application/json");
    int status=body.isEmpty()?http.GET():http.POST(body);
    const char *error=nullptr;
    if(status==401)error="Expired code or access. Pair again";
    else if(status==404)error="Study a game on the website first";
    else if(status==422)error="Favorites full (256)";
    else if(status==409)error="Newer progress online. Reload";
    else if(status!=200)error="Network error. Retry";
    else if(http.getSize()>12000 || deserializeJson(response,http.getStream(),DeserializationOption::NestingLimit(2)))error="Invalid data";
    http.end();
    return error;
}

const char *pair(String code) {
    code.toLowerCase();
    if(code.length()!=16)return "Code must have 16 digits";
    for(char c:code)if(!isxdigit(c))return "Use 0-9 and a-f";
    JsonDocument result;
    auto err=request("pair",result,String("{\"code\":\"")+code+"\"}");
    if(err)return err;
    String key=result["token"]|"";
    if(key.length()!=43 || prefs.putString("token",key)!=43)return "Could not store access";
    token=key;
    owner=result["owner"]|"";
    prefs.putString("owner",owner);
    return nullptr;
}

const char *pull() {
    if(!token.length())return "Press P to pair";
    JsonDocument data;
    if(auto err=request("latest",data))return err;
    const char *moves=data["moves"]|"";
    int count=data["total"]|0;
    int position=data["ply"]|-1;
    auto gameId=data["game"].as<uint32_t>();
    auto updated=data["updated"].as<uint64_t>();
    if(count<1||count>512||strlen(moves)!=count*16||position<0||position>count||!gameId||!updated)return "Invalid game";
    size_t written=0;
    if(mbedtls_base64_decode((uint8_t*)card::raw,sizeof card::raw,&written,(const uint8_t*)moves,strlen(moves)) || written!=count*12)return "Invalid move data";
    static char title[40],result[9];
    strlcpy(title,data["title"]|"Chess Pocket",sizeof title);
    strlcpy(result,data["result"]|"*",sizeof result);
    if(!card::decode(title,result,count))return "Invalid move";
    id=gameId;
    revision=updated;
    original=position;
    return nullptr;
}

const char *push(int ply) {
    if(ply==original)return nullptr;
    JsonDocument body, response;
    body["game"]=id;
    body["ply"]=ply;
    body["updated"]=revision;
    String payload;
    serializeJson(body,payload);
    if(auto err=request("study",response,payload))return err;
    revision=response["updated"].as<uint64_t>();
    original=ply;
    return nullptr;
}
}
