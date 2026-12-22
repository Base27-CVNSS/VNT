#include "vnt_ep.h"
#include "vnt.h"
#include <cstddef>
#include <cstring>
#include <new>

static_assert(sizeof(VntTensorView)==16 && offsetof(VntTensorView,bytes)==8);
static_assert(alignof(VntAllocator)==8 && sizeof(VntEpApi)==80 && sizeof(VntStatus)==4);
struct VntEpFactory { VntAllocator a; };
struct VntEp { VntAllocator a; };
namespace {
struct Graph { VntAllocator a; const VntEp* owner; int op; int64_t m,k,n,g; };
template<class T> T* make(VntAllocator a) {
    void* p=a.alloc(a.user,sizeof(T));
    if(!p) return nullptr;
    if(uintptr_t(p)%alignof(T)) { a.free(a.user,p); return nullptr; }
    auto obj=new(p) T{};
    obj->a=a;
    return obj;
}
template<class T> VntStatus release(T* obj) {
    if(!obj) return VNT_ERR_INVALID_ARG;
    auto a=obj->a;
    obj->~T();
    a.free(a.user,obj);
    return VNT_OK;
}
VntStatus version(VntEpVersion* v) {
    if(!v) return VNT_ERR_INVALID_ARG;
    *v={VNT_EP_ABI_VERSION,VNT_ORT_API_VERSION_MIN,VNT_ORT_API_VERSION_MAX};
    return VNT_OK;
}
VntStatus init(const VntHostApi* host,const VntAllocator* a,VntEpFactory** f) {
    if(!f) return VNT_ERR_INVALID_ARG;
    *f=nullptr;
    if(!host||!a||!a->alloc||!a->free) return VNT_ERR_INVALID_ARG;
    if(host->abi!=VNT_EP_ABI_VERSION) return VNT_ERR_ABI_MISMATCH;
    if(host->ort_api_version<VNT_ORT_API_VERSION_MIN||host->ort_api_version>VNT_ORT_API_VERSION_MAX)
        return VNT_ERR_ORT_VERSION;
    *f=make<VntEpFactory>(*a);
    return *f?VNT_OK:VNT_ERR_OUT_OF_MEMORY;
}
VntStatus create(VntEpFactory* f,void*,VntEp** ep) {
    if(!f||!ep) return VNT_ERR_INVALID_ARG;
    *ep=make<VntEp>(f->a);
    return *ep?VNT_OK:VNT_ERR_OUT_OF_MEMORY;
}
VntStatus cap(VntEp* e,VntCapability* c) {
    if(!e||!c) return VNT_ERR_INVALID_ARG;
    *c={1,1,1};
    return VNT_OK;
}
VntStatus compile(VntEp* e,const VntSubgraph* s,void** ctx) {
    if(!ctx||!s||!s->op||!e) return VNT_ERR_INVALID_ARG;
    *ctx=nullptr;
    int op=!std::strcmp(s->op,"MatMulTernary")?1:!std::strcmp(s->op,"Tokenize")?2:
           !std::strcmp(s->op,"EmbeddingLookup")?3:0;
    if(!op) return VNT_ERR_UNSUPPORTED_OP;
    if(op!=2 && (s->m<=0||s->k<=0||s->n<=0||
       (s->group!=32&&s->group!=64&&s->group!=128))) return VNT_ERR_INVALID_ARG;
    auto g=make<Graph>(e->a);
    if(!g) return VNT_ERR_OUT_OF_MEMORY;
    *g={e->a,e,op,s->m,s->k,s->n,s->group};
    *ctx=g;
    return VNT_OK;
}
VntStatus run(VntEp* e,void* ctx,const VntTensorView* x,uint32_t nx,VntTensorView* y,
              uint32_t ny,VntRunResult* result) {
    if(!ctx||!x||!y||!result||!e||ny!=1||!y->data) return VNT_ERR_INVALID_ARG;
    auto& d=*static_cast<Graph*>(ctx);
    if(d.owner!=e) return VNT_ERR_INVALID_ARG;
    *result={"Invalid graph input",0};
    if(d.op==2) {
        if(nx!=1) return VNT_ERR_INVALID_ARG;
        int count=vnt_tokens((const char*)x->data,x->bytes,(uint32_t*)y->data,y->bytes/4);
        if(count<0) return VNT_ERR_INVALID_ARG;
        *result={nullptr,uint64_t(count)};
        return VNT_OK;
    }
    uint64_t m=d.m,k=d.k,n=d.n,g=d.g;
    if(nx!=4||x[0].bytes!=(d.op==1?4*m*k:4*m)||x[1].bytes!=(k+7)/8*n||
       x[2].bytes!=x[1].bytes||x[3].bytes!=(k+g-1)/g*n*2||
       y->bytes<m*n*(d.op==1?4:2)) return VNT_ERR_INVALID_ARG;
    auto p=(const uint8_t*)x[1].data,q=(const uint8_t*)x[2].data;
    auto s=(const uint16_t*)x[3].data;
    int status=d.op==1?
        vnt_mm((const float*)x[0].data,p,q,s,(float*)y->data,int(m),int(k),int(n),int(g)):
        vnt_embedding((const uint32_t*)x[0].data,int(m),p,q,s,(uint16_t*)y->data,int(k),int(n),int(g));
    if(status) return VNT_ERR_INVALID_ARG;
    *result={nullptr,m*n}; return VNT_OK;
}
VntStatus info(VntEp* e,const char** out) {
    if(!e||!out) return VNT_ERR_INVALID_ARG;
    *out=R"({"name":"VNT CPU","abi":1,"version":"0.1.0"})";
    return VNT_OK;
}
const VntEpApi api={version,init,release<VntEpFactory>,create,release<VntEp>,cap,compile,run,
    [](void* g){return release(static_cast<Graph*>(g));},info};
}
const VntEpApi* VntEpGetApi(uint32_t v) {return v==VNT_EP_ABI_VERSION?&api:nullptr;}
