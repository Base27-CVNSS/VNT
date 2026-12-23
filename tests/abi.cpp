#include "vnt_ep.h"
#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstddef>
// Freeze the LP64/LLP64 layouts consumed by external callers of VNT EP ABI 1.
static_assert(sizeof(void*)==8 && sizeof(VntStatus)==4);
static_assert(sizeof(VntEpVersion)==12 && alignof(VntEpVersion)==4);
static_assert(sizeof(VntHostApi)==8 && offsetof(VntHostApi,ort_api_version)==4);
static_assert(sizeof(VntAllocator)==24 && offsetof(VntAllocator,free)==16);
static_assert(sizeof(VntCapability)==12 && offsetof(VntCapability,embedding)==8);
static_assert(sizeof(VntSubgraph)==24 && offsetof(VntSubgraph,group)==20);
static_assert(sizeof(VntTensorView)==16 && offsetof(VntTensorView,bytes)==8);
static_assert(sizeof(VntRunResult)==16 && offsetof(VntRunResult,elements)==8);
static_assert(sizeof(VntEpApi)==80 && alignof(VntEpApi)==8);
static_assert(offsetof(VntEpApi,ep_get_info)==72 && offsetof(VntEpApi,ep_run)==56);
struct State { int n=0; bool fail=false; };
int main(){
    const auto api=VntEpGetApi(1);
    assert(api && !VntEpGetApi(0) && !VntEpGetApi(2));
    VntEpVersion v{};
    assert(api->get_version(&v)==0 && v.abi==1 && v.ort_min==16 && v.ort_max==20);
    State state;
    VntAllocator a{&state,[](void* s,uint64_t n)->void* {
        State& st=*static_cast<State*>(s);
        if(st.fail) return nullptr;
        st.n++; return std::malloc(n);
    },[](void* s,void* p){static_cast<State*>(s)->n--;std::free(p);}};
    VntHostApi h{2,20}; VntEpFactory* f{};
    assert(api->init(nullptr,&a,&f)==VNT_ERR_INVALID_ARG);
    assert(api->init(&h,&a,&f)==VNT_ERR_ABI_MISMATCH);
    h={1,21}; assert(api->init(&h,&a,&f)==VNT_ERR_ORT_VERSION);
    h={1,15}; assert(api->init(&h,&a,&f)==VNT_ERR_ORT_VERSION);
    h={1,20}; state.fail=true;
    assert(api->init(&h,&a,&f)==VNT_ERR_OUT_OF_MEMORY);
    state.fail=false;
    VntEp* e{}; VntCapability cap{}; const char* json=nullptr;
    assert(api->init(&h,&a,&f)==0 && api->factory_create_ep(f,nullptr,&e)==0);
    assert(api->ep_get_capability(e,&cap)==0 && cap.matmul && cap.tokens && cap.embedding);
    assert(api->ep_get_info(e,&json)==0 && std::strstr(json,"VNT"));
    void* g=nullptr;
    VntSubgraph d{"unknown",1,2,1,32};
    assert(api->ep_compile(e,&d,&g)==VNT_ERR_UNSUPPORTED_OP);
    d.op="MatMulTernary";
    assert(api->ep_compile(e,&d,&g)==0);
    float x[]={8,2}, y=0; uint8_t p=1,q=2; uint16_t scale=0x3800;
    VntTensorView in[]={{x,8},{&p,1},{&q,1},{&scale,2}},out{&y,4};
    VntRunResult r{};
    assert(api->ep_run(e,g,in,3,&out,1,&r)==VNT_ERR_INVALID_ARG);
    assert(api->ep_run(e,g,in,4,&out,1,&r)==0 && y==3 && r.elements==1);
    assert(api->ep_subgraph_release(g)==0);
    d.op="EmbeddingLookup"; uint32_t id=1; uint16_t value=0;
    in[0]={&id,4}; out={&value,2};
    assert(api->ep_compile(e,&d,&g)==0 && api->ep_run(e,g,in,4,&out,1,&r)==0 && value==0xb800);
    assert(api->ep_subgraph_release(g)==0);
    d.op="Tokenize"; char txt[]="Việt Nam"; uint32_t ids[2]{};
    in[0]={txt,sizeof(txt)-1}; out={ids,8};
    assert(api->ep_compile(e,&d,&g)==0 && api->ep_run(e,g,in,1,&out,1,&r)==0 && r.elements==2);
    assert(api->ep_subgraph_release(g)==0 && api->ep_release(e)==0 && api->factory_release(f)==0);
    assert(state.n==0);
    puts("ABI: version, guards, OOM, capabilities, compile, dispatch, release OK");
}
