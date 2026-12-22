// Optional ORT CPU custom operators. Separate from the VNT ABI v1 library.
#define ORT_API_MANUAL_INIT
#include <onnxruntime_cxx_api.h>
#include "vnt.h"
#include <climits>
#include <stdexcept>
#include <mutex>
namespace {
using Shape=std::vector<int64_t>;
void require(bool ok) { if(!ok) throw std::invalid_argument("VNT input shape, attribute or data"); }
struct Kernel {
    int op;
    int group=0;
    int64_t m=0,k=0,n=0;
    Kernel(int kind,const OrtKernelInfo* info):op(kind) {
        Ort::ConstKernelInfo attrs(info);
        if(op!=2) {
            auto g=attrs.GetAttribute<int64_t>("group_size");
            require(g==32||g==64||g==128);
            group=int(g);
            k=attrs.GetAttribute<int64_t>("K");
            n=attrs.GetAttribute<int64_t>("N");
            require(k>0&&k<=INT_MAX&&n>0&&n<=INT_MAX);
            if(op==1) {
                m=attrs.GetAttribute<int64_t>("M");
                require(m>0&&m<=INT_MAX&&attrs.GetAttribute<int64_t>("transB")==0);
            }
        }
    }
    OrtStatusPtr ComputeV2(OrtKernelContext* context) noexcept {
        try {
            Ort::KernelContext ctx(context);
            auto a=ctx.GetInput(0);
            auto shape=a.GetTensorTypeAndShapeInfo();
            if(op==2) {
                auto tok=ctx.GetInput(1);
                require(shape.GetElementCount()==1&&tok.GetTensorTypeAndShapeInfo().GetElementCount()==1);
                require(tok.GetStringTensorElement(0)=="vi-words-v1");
                auto text=a.GetStringTensorElement(0);
                int count=vnt_tokens(text.data(),text.size(),nullptr,0);
                require(count>=0);
                auto y=ctx.GetOutput(0,Shape{count});
                require(vnt_tokens(text.data(),text.size(),y.GetTensorMutableData<uint32_t>(),count)==count);
            } else {
                auto p=ctx.GetInput(1),q=ctx.GetInput(2),s=ctx.GetInput(3);
                require(p.GetTensorTypeAndShapeInfo().GetShape()==Shape{(k+7)/8,n});
                require(q.GetTensorTypeAndShapeInfo().GetShape()==Shape{(k+7)/8,n});
                require(s.GetTensorTypeAndShapeInfo().GetShape()==Shape{(k+group-1)/group,n});
                auto pos=p.GetTensorData<uint8_t>(),neg=q.GetTensorData<uint8_t>();
                auto scales=static_cast<const uint16_t*>(s.GetTensorRawData());
                if(op==1) {
                    require(shape.GetShape()==Shape{m,k});
                    auto y=ctx.GetOutput(0,Shape{m,n});
                    require(!vnt_mm(a.GetTensorData<float>(),pos,neg,scales,y.GetTensorMutableData<float>(),
                                    int(m),int(k),int(n),group));
                } else {
                    auto dims=shape.GetShape();
                    require(dims.size()==1&&dims[0]>0&&dims[0]<=INT_MAX);
                    auto y=ctx.GetOutput(0,Shape{dims[0],n});
                    require(!vnt_embedding(a.GetTensorData<uint32_t>(),int(dims[0]),pos,neg,scales,
                            static_cast<uint16_t*>(y.GetTensorMutableRawData()),int(k),int(n),group));
                }
            }
            return nullptr;
        } catch(const std::exception& e) { return Ort::Status(e).release(); }
    }
};
struct Op:Ort::CustomOpBase<Op,Kernel,true> {
    int kind;
    explicit Op(int k):kind(k){}
    const char* GetName() const {return kind==1?"MatMulTernary":kind==2?"Tokenize":"EmbeddingLookup";}
    size_t GetInputTypeCount() const {return kind==2?2:4;}
    size_t GetOutputTypeCount() const {return 1;}
    ONNXTensorElementDataType GetInputType(size_t i) const {
        if(kind==2) return ONNX_TENSOR_ELEMENT_DATA_TYPE_STRING;
        if(i==0) return kind==1?ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT:ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT32;
        return i==3?ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT16:ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT8;
    }
    ONNXTensorElementDataType GetOutputType(size_t) const {
        return kind==1?ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT:kind==2?ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT32:
            ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT16;
    }
    OrtStatusPtr CreateKernelV2(const OrtApi&,const OrtKernelInfo* info,void** out) const noexcept {
        try { *out=new Kernel(kind,info); return nullptr; }
        catch(const std::exception& e) { return Ort::Status(e).release(); }
    }
};
}
extern "C" VNT_API OrtStatusPtr ORT_API_CALL RegisterCustomOps(OrtSessionOptions* options,const OrtApiBase* base) {
    const auto* api=base->GetApi(ORT_API_VERSION);
    if(!api) return base->GetApi(16)->CreateStatus(ORT_FAIL,"VNT requires ORT API 20");
    try {
        static std::once_flag once;
        std::call_once(once,[api]{ Ort::InitApi(api); });
        static Op mm(1),tokens(2),embedding(3);
        static Ort::CustomOpDomain domain=[]{
            Ort::CustomOpDomain d("vn.base27.vnt");
            d.Add(&mm); d.Add(&tokens); d.Add(&embedding); return d;
        }();
        return api->AddCustomOpDomain(options,domain);
    } catch(const std::exception& e) {return api->CreateStatus(ORT_FAIL,e.what());}
}
