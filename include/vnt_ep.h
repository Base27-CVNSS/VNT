#pragma once
#include <stdint.h>
#if defined(_WIN32) && defined(VNT_EP_BUILD)
#define VNT_EXPORT __declspec(dllexport)
#elif defined(_WIN32)
#define VNT_EXPORT __declspec(dllimport)
#else
#define VNT_EXPORT __attribute__((visibility("default")))
#endif
#ifdef __cplusplus
extern "C" {
#endif
/* Support structs absent from §7.2. These layouts belong to the VNT 0.1 profile. */
typedef struct VntEpFactory VntEpFactory;
typedef struct VntEp VntEp;
typedef struct { uint32_t abi, ort_min, ort_max; } VntEpVersion;
typedef struct { uint32_t abi, ort_api_version; } VntHostApi;
typedef struct { void* user; void* (*alloc)(void*, uint64_t); void (*free)(void*,void*); } VntAllocator;
typedef struct { uint32_t matmul, tokens, embedding; } VntCapability;
typedef struct { const char* op; int32_t m,k,n,group; } VntSubgraph;
typedef struct { void* data; uint64_t bytes; } VntTensorView;
typedef struct { const char* error_message; uint64_t elements; } VntRunResult;
#define VNT_EP_ABI_VERSION        1u
#define VNT_ORT_API_VERSION_MIN   16u
#define VNT_ORT_API_VERSION_MAX   20u

typedef enum VntStatus {
    VNT_OK                    = 0,
    VNT_ERR_INVALID_ARG       = 1,
    VNT_ERR_ABI_MISMATCH      = 2,
    VNT_ERR_ORT_VERSION       = 3,
    VNT_ERR_UNSUPPORTED_OP    = 4,
    VNT_ERR_OUT_OF_MEMORY     = 5,
    VNT_ERR_ARTIFACT_INVALID  = 6,
    VNT_ERR_KERNEL_UNAVAILABLE= 7,
    VNT_ERR_NOT_IMPLEMENTED   = 8,
    VNT_ERR_INTERNAL          = 9
} VntStatus;

typedef struct VntEpApi {
    VntStatus (*get_version)(VntEpVersion* out);
    VntStatus (*init)(const VntHostApi* host, const VntAllocator* alloc,
                      VntEpFactory** out_factory);
    VntStatus (*factory_release)(VntEpFactory* f);
    VntStatus (*factory_create_ep)(VntEpFactory* f, void* session_options,
                                   VntEp** out_ep);
    VntStatus (*ep_release)(VntEp* ep);
    VntStatus (*ep_get_capability)(VntEp* ep, VntCapability* out_cap);
    VntStatus (*ep_compile)(VntEp* ep, const VntSubgraph* sg,
                            void** out_subgraph_ctx);
    VntStatus (*ep_run)(VntEp* ep, void* subgraph_ctx,
                        const VntTensorView* inputs, uint32_t input_count,
                        VntTensorView* outputs, uint32_t output_count,
                        VntRunResult* out_result);
    VntStatus (*ep_subgraph_release)(void* subgraph_ctx);
    VntStatus (*ep_get_info)(VntEp* ep, const char** out_json);
} VntEpApi;

VNT_EXPORT const VntEpApi* VntEpGetApi(uint32_t requested_abi_version);

#ifdef __cplusplus
}
#endif
