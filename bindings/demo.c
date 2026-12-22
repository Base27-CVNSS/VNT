#include <assert.h>
#include <stdio.h>
#include "vnt.h"
int main(void) {
    const float a[]={8,2};
    const uint8_t w[]={1,2};
    const uint16_t scales[]={0x3800};
    float y=0;
    assert(vnt_version()==1);
    assert(!vnt_linear(a,w,2,scales,2,&y,1,2,1,32));
    assert(y==3 && vnt_dot8(7,8,2)==4);
    printf("%s: %g\n",vnt_backend(),y);
    return 0;
}
