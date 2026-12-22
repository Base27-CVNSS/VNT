#include "vnt.h"
#include <cmath>
#include <cstring>
#include <cstddef>
#include <algorithm>
#include <limits>
#if (defined(__GNUC__) || defined(__clang__)) && (defined(__x86_64__) || defined(_M_X64)) && !defined(VNT_SCALAR)
# define X86 1
# include <immintrin.h>
# ifdef _MSC_VER
#  include <intrin.h>
# else
#  include <cpuid.h>
# endif
#elif defined(__aarch64__) && !defined(VNT_SCALAR)
# include <arm_neon.h>
# define NEON 1
#endif
static_assert(sizeof(void*)==8 && sizeof(float)==4 && std::numeric_limits<float>::is_iec559);

namespace {
float half(uint16_t h) {
    unsigned e=(h>>10)&31, frac=h&1023;
    if (!e) return (h&32768 ? -1.f : 1.f)*float(frac)*0x1p-24f;
    uint32_t bits=((h&32768u)<<16) | ((e==31?255:e+112)<<23) | (frac<<13);
    float f;
    std::memcpy(&f,&bits,4);
    return f;
}
uint16_t to_half(float f) {
    uint32_t x;
    std::memcpy(&x,&f,4);
    uint16_t sign=(x>>16)&0x8000;
    int e=int((x>>23)&255)-112;
    uint32_t frac=x&0x7fffff;
    if (e>=31) return sign | ((e==143 && frac)?0x7e00:0x7c00);
    if (e < -10) return sign;
    int shift=e<=0 ? 14-e : 13;
    if (e<=0) { frac|=1u<<23; e=0; }
    uint32_t rounded=(frac+((1u<<(shift-1))-1)+((frac>>shift)&1))>>shift;
    return sign | ((e<<10)+rounded);
}
bool aligned(const void* p,size_t a) { return p && uintptr_t(p)%a==0; }
bool dims(int m,int k,int n,int g) {
    return m>0 && k>0 && n>0 && (g==32 || g==64 || g==128)
        && size_t(m)*n<=PTRDIFF_MAX/4 && size_t(m)*k<=PTRDIFF_MAX/4
        && size_t(k)*n<=PTRDIFF_MAX/4;
}
inline float weight(const uint8_t* p,const uint8_t* q,const uint16_t* s,
                    size_t r,size_t j,size_t n,int g) {
    size_t i=(r/8)*n+j;
    int sign=((p[i]>>(r%8))&1)-((q[i]>>(r%8))&1);
    return float(sign)*half(s[(r/g)*n+j]);
}
using Kernel=void(*)(const float*,const uint8_t*,const uint8_t*,const uint16_t*,float*,int,int,int);
#define ROW_ARGS const float* a,const uint8_t* p,const uint8_t* q,const uint16_t* s,float* c,int k,int n,int g
void tail(ROW_ARGS,int start) {
    for(int j=start;j<n;j++) {
        float v=0;
        for(int r=0;r<k;r++) v+=a[r]*weight(p,q,s,r,j,n,g);
        c[j]=v;
    }
}
void scalar(ROW_ARGS) { tail(a,p,q,s,c,k,n,g,0); }
#ifdef X86
// Vectorize independent columns. Retain scalar K order and disable contraction.
__attribute__((target("avx2,f16c"))) void avx2(ROW_ARGS) {
    int j=0;
    for(;j<=n-8;j+=8) {
        auto sum=_mm256_setzero_ps();
        for(int r=0;r<k;r++) {
            size_t i=size_t(r/8)*n+j;
            auto pos=_mm256_cvtepu8_epi32(_mm_loadl_epi64((const __m128i*)(p+i)));
            auto neg=_mm256_cvtepu8_epi32(_mm_loadl_epi64((const __m128i*)(q+i)));
            auto bit=_mm256_set1_epi32(1<<(r%8));
            auto sign=_mm256_sub_epi32(_mm256_cmpeq_epi32(_mm256_and_si256(neg,bit),bit),
                                       _mm256_cmpeq_epi32(_mm256_and_si256(pos,bit),bit));
            auto sc=_mm256_cvtph_ps(_mm_loadu_si128((const __m128i*)(s+size_t(r/g)*n+j)));
            auto w=_mm256_mul_ps(sc,_mm256_cvtepi32_ps(sign));
            sum=_mm256_add_ps(sum,_mm256_mul_ps(_mm256_set1_ps(a[r]),w));
        }
        _mm256_storeu_ps(c+j,sum);
    }
    tail(a,p,q,s,c,k,n,g,j);
}
#ifndef VNT_NO_AVX512
__attribute__((target("avx512f,avx512bw"))) void avx512(ROW_ARGS) {
    int j=0;
    for(;j<=n-16;j+=16) {
        auto sum=_mm512_setzero_ps();
        for(int r=0;r<k;r++) {
            size_t i=size_t(r/8)*n+j;
            auto pos=_mm512_maskz_cvtepu8_epi32(0xffff,_mm_loadu_si128((const __m128i*)(p+i)));
            auto neg=_mm512_maskz_cvtepu8_epi32(0xffff,_mm_loadu_si128((const __m128i*)(q+i)));
            auto bit=_mm512_set1_epi32(1<<(r%8));
            auto sign=_mm512_sub_epi32(_mm512_maskz_set1_epi32(_mm512_test_epi32_mask(pos,bit),1),
                                       _mm512_maskz_set1_epi32(_mm512_test_epi32_mask(neg,bit),1));
            auto sc=_mm512_maskz_cvtph_ps(0xffff,_mm256_loadu_si256((const __m256i*)(s+size_t(r/g)*n+j)));
            auto w=_mm512_mul_ps(sc,_mm512_maskz_cvtepi32_ps(0xffff,sign));
            sum=_mm512_add_ps(sum,_mm512_mul_ps(_mm512_set1_ps(a[r]),w));
        }
        _mm512_storeu_ps(c+j,sum);
    }
    tail(a,p,q,s,c,k,n,g,j);
}
#endif
#elif defined(NEON)
void neon(ROW_ARGS) {
    int j=0;
    for(;j<=n-4;j+=4) {
        auto sum=vdupq_n_f32(0);
        for(int r=0;r<k;r++) {
            float w[4];
            for(int l=0;l<4;l++) w[l]=weight(p,q,s,r,j+l,n,g);
            sum=vaddq_f32(sum,vmulq_n_f32(vld1q_f32(w),a[r]));
        }
        vst1q_f32(c+j,sum);
    }
    tail(a,p,q,s,c,k,n,g,j);
}
#endif
struct Impl { Kernel fn; const char* name; };
Impl select_kernel() {
#ifdef X86
#ifndef VNT_NO_AVX512
    if(__builtin_cpu_supports("avx512f") && __builtin_cpu_supports("avx512bw")) return {avx512,"AVX-512"};
#endif
    // F16C is reported by CPUID leaf 1, ECX bit 29.
#ifdef _MSC_VER
    int regs[4]; __cpuid(regs,1);
    bool f16c=(regs[2] & (1<<29))!=0;
#else
    unsigned a,b,c,d;
    bool f16c=__get_cpuid(1,&a,&b,&c,&d) && (c&(1u<<29));
#endif
    if(__builtin_cpu_supports("avx2") && f16c) return {avx2,"AVX2"};
#elif defined(NEON)
    return {neon,"NEON"};
#endif
    return {scalar,"scalar"};
}
const Impl impl=select_kernel();
bool valid(const uint8_t* p,const uint8_t* q,const uint16_t* s,int k,int n,int g) {
    if(!p || !q || !aligned(s,2)) return false;
    for(size_t i=0;i<((size_t(k)+7)/8)*n;i++) if(p[i]&q[i]) return false;
    for(size_t i=0;i<((size_t(k)+g-1)/g)*n;i++) if((s[i]&0x7c00)==0x7c00) return false;
    return true;
}
}

int32_t vnt_version() { return 1; }
const char* vnt_backend() { return impl.name; }
float vnt_dot8(uint8_t pos,uint8_t neg,float value) {
    int sum=0;
    for(int i=0;i<8;i++) sum+=((pos>>i)&1)-((neg>>i)&1);
    return value*sum;
}
int vnt_prepack(const uint8_t* src,uint64_t len,uint8_t* dst,uint64_t capacity,int k,int n) {
    if(!src || !dst || !dims(1,k,n,32)) return 1;
    size_t plane=(size_t(k)*n+7)/8, stride=((size_t(k)+7)/8)*n;
    if(len!=plane*2 || capacity<stride*2) return 1;
    std::memset(dst,0,2*stride);
    for(size_t i=0;i<plane;i++) if(src[i]&src[plane+i]) return 6;
    for(size_t r=0;r<size_t(k);r++) for(int j=0;j<n;j++) {
        size_t bit=r*n+j, i=(r/8)*n+j;
        dst[i]|=((src[bit/8]>>(bit%8))&1)<<(r%8);
        dst[stride+i]|=((src[plane+bit/8]>>(bit%8))&1)<<(r%8);
    }
    return 0;
}
int vnt_linear(const float* a,const uint8_t* b,uint64_t bytes,const uint16_t* s,
               uint64_t sb,float* c,int m,int k,int n,int g) {
    if(!dims(m,k,n,g) || !b || !aligned(a,4) || !aligned(c,4) || !aligned(s,2)) return 1;
    size_t plane=(size_t(k)*n+7)/8;
    if(bytes!=2*plane || sb!=((size_t(k)+g-1)/g)*n*2) return 1;
    for(size_t t=0;t<plane;t++) if(b[t]&b[plane+t]) return 6;
    for(size_t i=0;i<sb/2;i++) if((s[i]&0x7c00)==0x7c00) return 6;
    // No unpacked matrix and no prepack allocation for one-off L1 calls.
    for(int i=0;i<m;i++) for(int j=0;j<n;j++) {
        float sum=0;
        for(int r=0;r<k;r++) {
            size_t t=size_t(r)*n+j;
            int w=((b[t/8]>>(t%8))&1)-((b[plane+t/8]>>(t%8))&1);
            sum+=a[size_t(i)*k+r]*(w*half(s[size_t(r/g)*n+j]));
        }
        c[size_t(i)*n+j]=sum;
    }
    return 0;
}
int vnt_mm(const float* a,const uint8_t* p,const uint8_t* q,const uint16_t* s,
           float* c,int m,int k,int n,int g) {
    if(!dims(m,k,n,g) || !aligned(a,4) || !aligned(c,4) || !valid(p,q,s,k,n,g)) return 1;
#ifdef _OPENMP
#pragma omp parallel for if(m>=8)
#endif
    for(int i=0;i<m;i++) impl.fn(a+size_t(i)*k,p,q,s,c+size_t(i)*n,k,n,g);
    return 0;
}
void mpgemm_ternary(const void* a,const uint8_t* p,const uint8_t* q,const void* s,
                    void* c,int m,int k,int n,int g) {
    vnt_mm((const float*)a,p,q,(const uint16_t*)s,(float*)c,m,k,n,g);
}
int vnt_mm_f16(const uint16_t* a,const uint8_t* p,const uint8_t* q,const uint16_t* s,
               uint16_t* c,int m,int k,int n,int g) {
    if(!dims(m,k,n,g) || !aligned(a,2) || !aligned(c,2) || !valid(p,q,s,k,n,g)) return 1;
    for(int i=0;i<m;i++) for(int j=0;j<n;j++) {
        float v=0;
        for(int r=0;r<k;r++) v+=half(a[size_t(i)*k+r])*weight(p,q,s,r,j,n,g);
        c[size_t(i)*n+j]=to_half(v);
    }
    return 0;
}
int vnt_embedding(const uint32_t* ids,int count,const uint8_t* p,const uint8_t* q,
                  const uint16_t* s,uint16_t* out,int rows,int width,int g) {
    if(!dims(count,rows,width,g) || !aligned(ids,4) || !aligned(out,2) ||
       !valid(p,q,s,rows,width,g)) return 1;
    for(int i=0;i<count;i++) if(ids[i]>=unsigned(rows)) return 1;
    for(int i=0;i<count;i++) for(int j=0;j<width;j++)
        out[size_t(i)*width+j]=to_half(weight(p,q,s,ids[i],j,width,g));
    return 0;
}
