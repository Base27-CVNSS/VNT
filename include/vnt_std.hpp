#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>
#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#ifdef _MSC_VER
#pragma comment(lib,"Normaliz.lib")
#endif
#else
#include <dlfcn.h>
#endif

namespace vnt {
using Tokens=std::vector<std::string>;
using Vector=std::vector<double>;
using Text=const std::string&;
inline void setup() {
#ifdef _WIN32
    SetConsoleCP(CP_UTF8);
    SetConsoleOutputCP(CP_UTF8);
#endif
    std::ios::sync_with_stdio(false);
    std::cout<<std::boolalpha<<std::setprecision(16);
}
inline double finite(double x) {
    if(!std::isfinite(x)) throw std::domain_error("Non-finite number");
    return x;
}
inline double divide(double a,double b,bool rem) {
    if(!b) throw std::domain_error("Division by zero");
    return finite(rem?std::fmod(a,b):a/b);
}
inline double trit(double v) {
    if(v!=0 && v!=1 && v!=-1) throw std::domain_error("Ternary requires -1, 0, 1");
    return v;
}
inline double dot(const Vector& a,const Vector& b) {
    if(a.size()!=b.size()) throw std::domain_error("Vector size");
    double v=0;
    for(size_t i=0;i<a.size();i++) v+=a[i]*trit(b[i]);
    return finite(v);
}
inline const std::string& input() {
    static const std::string line=[]{
        std::string s;
        std::getline(std::cin,s);
        if(!s.empty() && s.back()=='\r') s.pop_back();
        return s;
    }();
    return line;
}
inline bool contains(Text a,Text b) { return a.find(b)!=std::string::npos; }
inline std::string prompt(Text t,Text s) {return t+"\n"+s;}
inline uint32_t next(Text s,size_t& i) {
    auto fail=[](){throw std::runtime_error("Invalid UTF-8");};
    uint8_t c=s.at(i++);
    if(c<128) return c;
    if(c<194||c>244) fail();
    int count=c<224?1:c<240?2:3;
    uint32_t cp=c&(127>>(count+1));
    for(int j=0;j<count;j++) {
        uint8_t x=s.at(i++);
        if((x&192)!=128) fail();
        cp=cp*64+(x&63);
    }
    if((count==2&&cp<2048)||(count==3&&cp<65536)||cp>0x10ffff||(cp>=0xd800&&cp<=0xdfff)) fail();
    return cp;
}
inline std::string norm(Text s) {
    if(s.empty()) return {};
    if(s.size()>0x1fffffff) throw std::length_error("Text too long");
#ifdef _WIN32
    const int len=int(s.size());
    std::wstring buf(len,0);
    int n=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,s.data(),len,buf.data(),len);
    if(!n) throw std::runtime_error("Invalid UTF-8");
    int cap=NormalizeString(NormalizationC,buf.data(),n,nullptr,0);
    if(cap<=0) throw std::runtime_error("NFC");
    std::wstring tmp(cap,0);
    n=NormalizeString(NormalizationC,buf.data(),n,tmp.data(),cap);
    if(n<=0) throw std::runtime_error("NFC");
    int count=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,tmp.data(),n,nullptr,0,nullptr,nullptr);
    std::string out(count,0);
    if(!count||!WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,tmp.data(),n,out.data(),count,nullptr,nullptr))
        throw std::runtime_error("UTF-8");
    return out;
#else
    // Load the system ICU C API once. The ABI suffix follows the installed ICU major.
    struct Icu {
        using Get=const void*(*)(int*);
        using Normalize=int(*)(const void*,const char16_t*,int,char16_t*,int,int*);
        using From=char16_t*(*)(char16_t*,int,int*,const char*,int,int*);
        using To=char*(*)(char*,int,int*,const char16_t*,int,int*);
        void* lib=dlopen("libicuuc.so",RTLD_NOW|RTLD_LOCAL);
        std::string suffix;
        void* sym(std::string name) {return dlsym(lib,(name+suffix).c_str());}
        Normalize normalize; From from; To to; const void* nfc;
        Icu() {
            if(!lib) for(int i=99;i>=60&&!lib;i--)
                lib=dlopen(("libicuuc.so."+std::to_string(i)).c_str(),RTLD_NOW|RTLD_LOCAL);
            if(!lib) throw std::runtime_error("Missing libicuuc");
            for(int i=99;i>=60&&!sym("unorm2_getNFCInstance");i--) suffix="_"+std::to_string(i);
            auto get=(Get)sym("unorm2_getNFCInstance");
            normalize=(Normalize)sym("unorm2_normalize");
            from=(From)sym("u_strFromUTF8"); to=(To)sym("u_strToUTF8");
            if(!get||!normalize||!from||!to) throw std::runtime_error("ICU symbols");
            int e=0; nfc=get(&e);
            if(e>0||!nfc) throw std::runtime_error("ICU NFC");
        }
    };
    static Icu icu;
    std::u16string buf(s.size()+1,0), tmp(s.size()*3+1,0);
    int n=0,e=0;
    icu.from(buf.data(),int(buf.size()),&n,s.data(),int(s.size()),&e);
    if(e>0) throw std::runtime_error("Invalid UTF-8");
    n=icu.normalize(icu.nfc,buf.data(),n,tmp.data(),int(tmp.size()),&e);
    if(e>0||n>0x1fffffff) throw std::runtime_error("NFC");
    std::string out(3*n+1,0);
    int used=0; icu.to(out.data(),int(out.size()),&used,tmp.data(),n,&e);
    if(e>0) throw std::runtime_error("UTF-8");
    out.resize(used); return out;
#endif
}
inline double len(Text s) {
    size_t count=0;
    for(size_t i=0;i<s.size();count++) next(s,i);
    return double(count);
}
template<class T> double len(const std::vector<T>& v) { return double(v.size()); }
inline bool space(uint32_t c) {
    return c==32||(c>=9&&c<=13)||c==160||c==0x1680||(c>=0x2000&&c<=0x200a)||
           c==0x2028||c==0x2029||c==0x202f||c==0x205f||c==0x3000||c==0xfeff;
}
inline std::string speech(Text s) {
    auto a=norm(s);
    std::string out;
    bool gap=false;
    for(size_t i=0;i<a.size();) {
        size_t j=i; auto c=next(a,i);
        if(space(c)) gap=true;
        else { if(gap&&!out.empty()) out+=' '; gap=false; out.append(a,j,i-j); }
    }
    return out;
}
inline std::string lower(Text s) {
    std::string out;
    for(size_t i=0;i<s.size();) {
        size_t j=i; auto c=next(s,i);
        if((c>=65&&c<=90)||(c>=192&&c<=222&&c!=215)) c+=32;
        else if((c>=0x1ea0&&c<=0x1ef8&&!(c&1))||c==0x102||c==0x110||c==0x128||
                c==0x168||c==0x1a0||c==0x1af) c++;
        else { out.append(s,j,i-j); continue; }
        if(c<128) out+=char(c);
        else {
            if(c>=2048) out+=char(224|(c>>12));
            out+=char((c>=2048?128:192)|((c>>6)&63)); out+=char(128|(c&63));
        }
    }
    return out;
}
inline Tokens split(Text s) {
    Tokens a;
    size_t p=0;
    while(true) {
        auto q=s.find('|',p);
        a.push_back(s.substr(p,q-p));
        if(q==std::string::npos) return a;
        p=q+1;
    }
}
inline std::string join(const Tokens& v,Text sep) {
    std::string s;
    for(size_t i=0;i<v.size();i++) { if(i) s+=sep; s+=v[i]; }
    return s;
}
inline Tokens tokenize(Text text,Text phrases="") {
    auto s=norm(text); Tokens a;
    size_t start=0;
    for(size_t i=0;i<s.size();) {
        size_t j=i; auto c=next(s,i);
        bool word=(c>=65&&c<=90)||(c>=97&&c<=122)||(c>=48&&c<=57)||
                  c==95||(c>=192&&c<=0x1ef9&&c!=215&&c!=247);
        if(!word||space(c)) {
            if(j>start) a.push_back(s.substr(start,j-start));
            if(!space(c)) a.push_back(s.substr(j,i-j));
            start=i;
        }
    }
    if(start<s.size()) a.push_back(s.substr(start));
    if(phrases.empty()) return a;
    auto entries=split(norm(phrases));
    std::unordered_set<std::string> dict(entries.begin(),entries.end());
    Tokens out;
    for(size_t i=0;i<a.size();) {
        size_t k=1; std::string p=a[i],best=p;
        for(size_t j=1;j<8&&i+j<a.size();j++) {
            p+=" "+a[i+j];
            if(dict.count(p)) {best=p;k=j+1;}
        }
        out.push_back(best); i+=k;
    }
    return out;
}
// One edge per token prefix. Terminals hold the label for the longest match.
class Tagger {
    struct Node {
        std::unordered_map<std::string, size_t> children;
        std::string label;
    };
    std::vector<Node> nodes{1};
public:
    explicit Tagger(Text rules) {
        if(rules.size()>1048576) throw std::length_error("Từ điển vượt 1 MiB");
        size_t pos=rules.compare(0,3,"\xef\xbb\xbf")==0?3:0, row=0;
        while(pos<rules.size()) {
            auto end=rules.find('\n',pos);
            auto line=rules.substr(pos,end-pos); ++row;
            pos=end==std::string::npos?rules.size():end+1;
            if(!line.empty()&&line.back()=='\r') line.pop_back();
            if(line.find_first_not_of(" \t")==std::string::npos) continue;
            auto sep=line.find_first_of(" \t");
            auto code=line.substr(0,sep);
            auto phrase=sep==std::string::npos?Tokens{}:tokenize(line.substr(sep+1));
            auto where="Từ điển dòng "+std::to_string(row)+" · ";
            if(code.empty()||code.size()>32||code=="O"||code[0]<'A'||code[0]>'Z'||
               code.find_first_not_of("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")!=std::string::npos||
               phrase.empty()||phrase.size()>32)
                throw std::invalid_argument(where+"cần mã nhãn và cụm từ có 1–32 token");
            size_t id=0;
            for(const auto& word:phrase) {
                auto result=nodes[id].children.emplace(word,nodes.size());
                id=result.first->second;
                if(result.second) nodes.emplace_back();
            }
            if(!nodes[id].label.empty()&&nodes[id].label!=code)
                throw std::invalid_argument(where+"cụm từ có hai nhãn khác nhau");
            nodes[id].label=code;
        }
        if(nodes.size()==1) throw std::invalid_argument("Từ điển trống");
    }
    Tokens operator()(const Tokens& words) const {
        Tokens labels(words.size(),"O");
        for(size_t i=0;i<words.size();) {
            size_t node=0,end=i+1,best=0;
            for(size_t j=i;j<words.size();j++) {
                const auto& children=nodes[node].children;
                auto it=children.find(words[j]);
                if(it==children.end()) break;
                node=it->second;
                if(!nodes[node].label.empty()) {best=node; end=j+1;}
            }
            if(best) for(size_t j=i;j<end;j++) labels[j]=(j==i?"B-":"I-")+nodes[best].label;
            i=end;
        }
        return labels;
    }
};
inline Tokens label(const Tokens& words,Text rules) { return Tagger(rules)(words); }
inline Tokens label(const Tokens& a,Text text,Text tag) {
    auto b=tokenize(text); Tokens out(a.size(),"O");
    for(size_t i=0;!b.empty()&&i+b.size()<=a.size();) {
        if(std::equal(b.begin(),b.end(),a.begin()+i)) {
            for(size_t j=0;j<b.size();j++) out[i+j]=(j?"I-":"B-")+tag;
            i+=b.size();
        } else i++;
    }
    return out;
}
inline Vector ids(const Tokens& a) {
    Vector out;
    for(auto& s:a) {
        uint32_t h=2166136261u;
        for(unsigned char c:s) h=(h^c)*16777619u;
        out.push_back(h);
    }
    return out;
}
inline Vector ids(const Tokens& a,Text vocab) {
    std::unordered_map<std::string,unsigned> table;
    unsigned i=1; for(auto& w:split(norm(vocab))) table[w]=i++;
    Vector out;
    for(auto& s:a) out.push_back(table.count(s)?table.at(s):0);
    return out;
}
inline double wer(const Tokens& a,const Tokens& b) {
    if(a.empty()||b.size()>10000000/a.size()) throw std::domain_error("WER size");
    std::vector<size_t> row(b.size()+1);
    for(size_t j=0;j<=b.size();j++) row[j]=j;
    for(size_t i=1;i<=a.size();i++) {
        size_t diag=i-1; row[0]=i;
        for(size_t j=1;j<=b.size();j++) {
            size_t v=row[j];
            row[j]=std::min({v+1,row[j-1]+1,diag+(a[i-1]!=b[j-1])});
            diag=v;
        }
    }
    return double(row.back())/a.size();
}
template<class T> void print(const T& x) {std::cout<<x<<'\n';}
template<class T> void print(const std::vector<T>& a) {
    for(size_t i=0;i<a.size();i++) std::cout<<(i?" | ":"")<<a[i];
    std::cout<<'\n';
}
}
