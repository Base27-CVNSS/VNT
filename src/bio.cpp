// VNT offline corpus labelling. Keep only the dictionary and the current sentence.
#include "vnt_std.hpp"
#include <filesystem>
#include <fstream>
#include <memory>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
void json_string(vnt::Text s) {
    static constexpr char hex[]="0123456789abcdef";
    std::cout.put('"');
    for(unsigned char c:s) {
        if(c<32) std::cout<<"\\u00"<<hex[c>>4]<<hex[c&15];
        else {
            if(c=='"'||c=='\\') std::cout.put('\\');
            std::cout.put(char(c));
        }
    }
    std::cout.put('"');
}
void array(const vnt::Tokens& words) {
    std::cout.put('[');
    for(size_t i=0;i<words.size();i++) {
        if(i) std::cout.put(',');
        json_string(words[i]);
    }
    std::cout.put(']');
}
void write_record(size_t row,vnt::Text text,const vnt::Tagger& tagger,bool conll) {
    auto words=vnt::tokenize(text),labels=tagger(words);
    if(conll) {
        for(const auto& w:words) for(unsigned char c:w)
            if(c<32||c==127) throw std::runtime_error("Ký tự điều khiển không hợp lệ trong CoNLL");
        for(size_t i=0;i<words.size();i++) std::cout<<words[i]<<'\t'<<labels[i]<<'\n';
        std::cout<<'\n';
    } else {
        std::cout<<"{\"line\":"<<row<<",\"text\":";
        json_string(text);
        std::cout<<",\"tokens\":";
        array(words);
        std::cout<<",\"labels\":";
        array(labels);
        std::cout<<"}\n";
    }
}
}
#ifdef _WIN32
int wmain(int argc,wchar_t** argv) {
    _setmode(_fileno(stdin),_O_BINARY);
#else
int main(int argc,char** argv) {
#endif
    vnt::setup();
    const bool conll=argc==3&&std::filesystem::path(argv[2])=="--conll";
    if(argc!=2&&!conll) {
        std::cerr<<"vnt-bio nhan.tsv [--conll] < cau.txt > ket-qua.jsonl\n";
        return 2;
    }
    size_t row=0;
    try {
        constexpr size_t limit=1024*1024;
        std::ifstream dict(std::filesystem::path(argv[1]),std::ios::binary|std::ios::ate);
        if(!dict) throw std::runtime_error("Không mở được từ điển");
        auto n=dict.tellg();
        if(n<0||n>std::streamoff(limit)) throw std::runtime_error("Từ điển vượt 1 MiB");
        std::string rules(size_t(n),'\0');
        if(!dict.seekg(0).read(rules.data(),std::streamsize(n))) throw std::runtime_error("Lỗi đọc từ điển");
        const vnt::Tagger tagger(rules);
        auto line=std::make_unique<char[]>(limit+2);
        std::cout.exceptions(std::ios::badbit|std::ios::failbit);
        std::cin.tie(nullptr);
        for(;;) {
            std::cin.getline(line.get(),limit+2);
            if(std::cin.bad()) throw std::runtime_error("Lỗi đọc văn bản");
            if(std::cin.eof()&&!std::cin.gcount()) break;
            ++row;
            if(std::cin.fail()) throw std::runtime_error("Câu vượt 1 MiB");
            size_t len=size_t(std::cin.gcount())-(std::cin.eof()?0:1);
            if(len&&line[len-1]=='\r') --len;
            if(len>limit) throw std::runtime_error("Câu vượt 1 MiB");
            std::string text(line.get(),len);
            if(row==1&&text.compare(0,3,"\xef\xbb\xbf")==0) text.erase(0,3);
            write_record(row,text,tagger,conll);
            if(std::cin.eof()) break;
        }
        std::cout.flush();
        return 0;
    } catch(const std::exception& e) {
        if(row) std::cerr<<"Dòng "<<row<<" · ";
        std::cerr<<e.what()<<'\n';
        return 1;
    }
}
