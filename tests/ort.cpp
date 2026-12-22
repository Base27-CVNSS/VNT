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
    return result!=3;
}
