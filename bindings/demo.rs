#[link(name = "vnt")]
unsafe extern "C" {
    fn vnt_version() -> i32;
    fn vnt_linear(a:*const f32, planes:*const u8, bytes:u64, scales:*const u16,
                  scale_bytes:u64, out:*mut f32, m:i32,k:i32,n:i32,g:i32) -> i32;
    fn vnt_tokens(text:*const u8, len:u64, ids:*mut u32, capacity:u64) -> i32;
}

fn tokenize(text: &str) -> Result<Vec<u32>, i32> {
    let n=unsafe { vnt_tokens(text.as_ptr(),text.len() as u64,std::ptr::null_mut(),0) };
    if n<0 { return Err(n); }
    let mut ids=vec![0;n as usize];
    let rc=unsafe { vnt_tokens(text.as_ptr(),text.len() as u64,ids.as_mut_ptr(),n as u64) };
    if rc!=n { return Err(rc); }
    Ok(ids)
}
fn main() {
    let mut y=0.0f32;
    unsafe {
        assert_eq!(vnt_version(),1);
        let rc=vnt_linear([8.0,2.0].as_ptr(),[1,2].as_ptr(),2,[0x3800].as_ptr(),2,&mut y,1,2,1,32);
        assert_eq!(rc,0);
    }
    assert_eq!(y,3.0);
    let ids=tokenize("Việt Nam").unwrap();
    assert_eq!(ids,vec![2363231675,2434481351]);
    println!("VNT {y} {ids:?}");
}
