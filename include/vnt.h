#ifndef VNT_H
#define VNT_H
#include <stdint.h>
#if defined(VNT_EP_BUILD)
# define VNT_API
#elif defined(_WIN32) && defined(VNT_BUILD)
# define VNT_API __declspec(dllexport)
#elif defined(_WIN32)
# define VNT_API __declspec(dllimport)
#else
# define VNT_API __attribute__((visibility("default")))
#endif
#ifdef __cplusplus
extern "C" {
#endif
/* All tensors contiguous. Input/output buffers must be disjoint.
   ABI targets 64-bit PCs. Callers own memory for the duration of a call. */
VNT_API int32_t vnt_version(void);
VNT_API const char* vnt_backend(void);
VNT_API float vnt_dot8(uint8_t pos, uint8_t neg, float value);
/* L1: pos || neg packed row-major [K,N]. Scale bits in host byte order. */
VNT_API int vnt_linear(const float* a, const uint8_t* planes, uint64_t bytes,
                       const uint16_t* scales, uint64_t scale_bytes, float* out,
                       int m, int k, int n, int group);
/* L2: two planes [ceil(K/8),N], bit (row % 8). */
VNT_API int vnt_prepack(const uint8_t* src, uint64_t len, uint8_t* dst,
                        uint64_t capacity, int k, int n);
VNT_API int vnt_mm(const float* a, const uint8_t* pos, const uint8_t* neg,
                   const uint16_t* scales, float* out, int m, int k, int n, int group);
VNT_API void mpgemm_ternary(const void* a, const uint8_t* pos, const uint8_t* neg,
                             const void* scales, void* out, int m, int k, int n, int group);
VNT_API int vnt_mm_f16(const uint16_t* a, const uint8_t* pos, const uint8_t* neg,
                       const uint16_t* scales, uint16_t* out, int m, int k, int n, int group);
VNT_API int vnt_embedding(const uint32_t* ids, int count, const uint8_t* pos,
                          const uint8_t* neg, const uint16_t* scales, uint16_t* out,
                          int rows, int width, int group);
VNT_API int vnt_tokens(const char* utf8, uint64_t len, uint32_t* ids, uint64_t capacity);
#ifdef __cplusplus
}
#endif
#endif
