function pcm(samples){
 return Int16Array.from(samples,v=>Math.round(v*32767))
}
function mp3(samples){
 const channels=Array.isArray(samples)?samples:[samples]
 const encoder=new lamejs.Mp3Encoder(channels.length,44100,192)
 const [data,right]=channels.map(pcm),chunks=[]
 for(let i=0;i<data.length;i+=1152)chunks.push(encoder.encodeBuffer(data.subarray(i,i+1152),right?.subarray(i,i+1152)))
 chunks.push(encoder.flush())
 return new Blob(chunks,{type:'audio/mpeg'})
}

// FLAC fixed blocks, independent 16-bit channels, first differences with Rice residuals.
// STREAMINFO leaves optional frame byte sizes and MD5 unspecified.
function flac(samples){
 const channels=(Array.isArray(samples)?samples:[samples]).map(pcm),n=channels[0].length
 const info=new Uint8Array(42)
 info.set([102,76,97,67,128,0,0,34,16,0,16,0])
 info.set([10,196,channels.length===2?66:64,240,n>>>24,n>>>16,n>>>8,n],18)
 const chunks=[info]
 function crc(buf,poly,shift,mask){
  let c=0
  for(const v of buf){
   c^=v<<shift
   for(let j=0;j<8;j++)c=((c<<1)^((c&(128<<shift))?poly:0))&mask
  }
  return c
 }
 for(let start=0,frame=0;start<n;start+=4096,frame++){
  const size=Math.min(n-start,4096)
  const bytes=[255,248,0x79,channels.length===2?24:8]
  if(frame<128)bytes.push(frame)
  else if(frame<2048)bytes.push(192|(frame>>6),128|(frame&63))
  else bytes.push(224|(frame>>12),128|((frame>>6)&63),128|(frame&63))
  bytes.push((size-1)>>8,(size-1)&255)
  bytes.push(crc(bytes,7,0,255))
  let bit=0,current=0
  function write(v,count){
   for(let j=count-1;j>=0;j--){
    current=(current<<1)|((v>>j)&1)
    if(++bit===8){bytes.push(current);current=bit=0}
   }
  }
  for(const data of channels){
  const block=data.subarray(start,start+size)
  const residual=new Uint32Array(size)
  let sum=0
  for(let i=1;i<size;i++){
   const d=block[i]-block[i-1]
   sum+=residual[i]=(d<<1)^(d>>31)
  }
  const k=Math.min(14,Math.max(0,Math.floor(Math.log2(1+sum/size))))
  if(size<8||k>=14){
   write(2,8)
   for(const v of block)write(v,16)
  }else{
   write(18,8);write(block[0],16)
   write(k,10)
   for(let i=1;i<size;i++){
    const v=residual[i]
    write(0,v>>k)
    write(1,1)
    write(v,k)
   }
  }
  }
  if(bit)write(0,8-bit)
  const checksum=crc(bytes,0x8005,8,65535)
  bytes.push(checksum>>8,checksum&255)
  chunks.push(Uint8Array.from(bytes))
 }
 return new Blob(chunks,{type:'audio/flac'})
}
