#include "vnt.h"
#include "vnt_std.hpp"
#include <climits>
int vnt_tokens(const char* utf8,uint64_t len,uint32_t* out,uint64_t capacity) {
    if(!utf8 || len>INT_MAX || (out && uintptr_t(out)%4)) return -1;
    try {
        auto ids=vnt::ids(vnt::tokenize(std::string(utf8,len)));
        if(ids.size()>INT_MAX) return -1;
        if(out) {
            if(capacity<ids.size()) return -2;
            for(size_t i=0;i<ids.size();i++) out[i]=uint32_t(ids[i]);
        }
        return int(ids.size());
    } catch(...) { return -1; }
}
