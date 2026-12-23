CXX ?= g++
CXXFLAGS ?= -O2
FLAGS = -std=c++17 -ffp-contract=off -Wall -Wextra -fvisibility=hidden -fPIC -Iinclude $(CXXFLAGS)
RPATH = -Lbuild -Wl,-rpath,'$$ORIGIN'
CORE = src/kernel.cpp src/tokens.cpp
HEADERS = include/vnt.h include/vnt_std.hpp
ORT_LIB ?= -lonnxruntime
.PHONY: all check large ort clean rust
all: build/libvnt.so build/libvnt_ep.so
build:
	mkdir -p build
build/libvnt.so: $(CORE) $(HEADERS) | build
	$(CXX) $(FLAGS) -shared $(CORE) -ldl -o $@
build/libvnt_ep.so: $(CORE) $(HEADERS) src/ep.cpp include/vnt_ep.h src/ep.map | build
	$(CXX) $(FLAGS) -DVNT_EP_BUILD -shared $(CORE) src/ep.cpp -ldl -Wl,--version-script=src/ep.map -o $@
build/abi: tests/abi.cpp build/libvnt_ep.so
	$(CXX) -Iinclude $< $(RPATH) -lvnt_ep -o $@
build/scalar.so: src/kernel.cpp include/vnt.h | build
	$(CXX) $(FLAGS) -shared -DVNT_SCALAR $< -o $@
build/avx2.so: src/kernel.cpp include/vnt.h | build
	$(CXX) $(FLAGS) -shared -DVNT_NO_AVX512 $< -o $@
build/demo: bindings/demo.c build/libvnt.so
	$(CC) -Iinclude $< $(RPATH) -lvnt -o $@
build/vnt-bio: src/bio.cpp include/vnt_std.hpp | build
	$(CXX) $(FLAGS) $< -ldl -o $@
check: all build/vnt-bio build/abi build/demo build/scalar.so build/avx2.so
	node tests/frontend.js
	python3 tests/bio_test.py
	python3 tests/l1_test.py
	python3 tests/kernel_test.py build/libvnt.so build/avx2.so build/scalar.so
	build/abi
	build/demo
	node vntc.js ffi-check examples/ffi.vnts bindings/double.h
	$(CC) -c bindings/double.c -o build/double.o
	node vntc.js build examples/ffi.vnts --link build/double.o -o build/ffi
	test "$$(build/ffi)" = "42"
	python3 tests/integration.py
large:
	python3 tests/l1_test.py --large
rust: build/libvnt.so
	rustc --edition 2021 bindings/demo.rs -L build -o build/rust
	LD_LIBRARY_PATH=build build/rust
ort: | build
	python3 tests/onnx_fixture.py
	$(CXX) $(FLAGS) -I$(ORT_INCLUDE) -shared $(CORE) src/ort.cpp -ldl -o build/libvnt_ort.so
	$(CXX) -std=c++17 -I$(ORT_INCLUDE) tests/ort.cpp $(ORT_LIB) -o build/ort
	build/ort
clean:
	rm -rf build
