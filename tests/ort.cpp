#include <onnxruntime_cxx_api.h>
#include <iostream>
int main() {
    Ort::Env env(ORT_LOGGING_LEVEL_WARNING,"VNT");
    Ort::SessionOptions opt;
    opt.SetIntraOpNumThreads(1);
    opt.RegisterCustomOpsLibrary(ORT_TSTR("build/libvnt_ort.so"));
    Ort::Session session(env,ORT_TSTR("build/test.onnx"),opt);
    auto mem=Ort::MemoryInfo::CreateCpu(OrtArenaAllocator,OrtMemTypeDefault);
    float a[]={8,2}; int64_t shape[]={1,2};
    auto x=Ort::Value::CreateTensor<float>(mem,a,2,shape,2);
    const char* in[]={"A"};const char* out[]={"Y"};
    auto y=session.Run(Ort::RunOptions{nullptr},in,&x,1,out,1);
    float result=y[0].GetTensorData<float>()[0];
    std::cout<<"ORT "<<OrtGetApiBase()->GetVersionString()<<" -> "<<result<<std::endl;
    if(result!=3) return 1;
    Ort::Session tok(env,ORT_TSTR("build/Tokenize.onnx"),opt);
    Ort::AllocatorWithDefaultOptions alloc;
    auto str=[&](const char* text) {
        int64_t dim=1;
        auto value=Ort::Value::CreateTensor(alloc,&dim,1,ONNX_TENSOR_ELEMENT_DATA_TYPE_STRING);
        value.FillStringTensor(&text,1);
        return value;
    };
    const char* names[]={"input","codec"};
    Ort::Value texts[]={str("Be\u0302\u0301n Tre."),str("vi-words-v1")};
    auto tokens=tok.Run(Ort::RunOptions{nullptr},names,texts,2,out,1);
    auto t=tokens[0].GetTensorData<uint32_t>();
    if(tokens[0].GetTensorTypeAndShapeInfo().GetElementCount()!=3||
       t[0]!=2383765035u||t[1]!=4205324338u||t[2]!=722245873u) return 2;
    std::cout<<"Tokenize NFC OK\n";
    Ort::Session lookup(env,ORT_TSTR("build/EmbeddingLookup.onnx"),opt);
    int64_t dim=3;
    uint32_t ids[]={2,0,1};
    auto keys=Ort::Value::CreateTensor<uint32_t>(mem,ids,3,&dim,1);
    const char* idName[]={"ids"};
    auto matrix=lookup.Run(Ort::RunOptions{nullptr},idName,&keys,1,out,1);
    const float expected[]={-0.5f,0,0.5f,-2,0,2};
    const auto* values=matrix[0].GetTensorData<Ort::Float16_t>();
    if(matrix[0].GetTensorTypeAndShapeInfo().GetElementCount()!=6) return 3;
    for(int i=0;i<6;i++) if(values[i].ToFloat()!=expected[i]) return 4;
    std::cout<<"EmbeddingLookup FP16 OK\n";
    return 0;
}
