(function(root){
'use strict';
const utf8=s=>new TextEncoder().encode(s);
const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const view=b=>new DataView(b.buffer,b.byteOffset,b.length);
function join(arrays){
  const result=new Uint8Array(arrays.reduce((n,b)=>n+b.length,0));
  let off=0;for(const a of arrays){result.set(a,off);off+=a.length;}
  return result;
}
const table=Array.from({length:256},(_,i)=>{
  let n=i;for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc32(bytes){
  let c=-1;for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);
  return (c^-1)>>>0;
}
function uint(n){const b=new Uint8Array(4);view(b).setUint32(0,n);return b;}
// Uncompressed deflate blocks keep browser PNG export synchronous and pixel-exact.
function deflate(bytes){
  let a=1,b=0;
  const out=[new Uint8Array([0x78,1])];
  for(let i=0;i<bytes.length;i+=65535){
    const chunk=bytes.subarray(i,i+65535),n=chunk.length;
    out.push(new Uint8Array([i+n===bytes.length?1:0,n,n>>8,~n,(~n)>>8]),chunk);
    for(const x of chunk){a=(a+x)%65521;b=(b+a)%65521;}
  }
  return join([...out,uint((b<<16)|a)]);
}
function png(w,h,rgba,compress=deflate){
  function chunk(key,data){
    const bytes=join([utf8(key),data]);
    return join([uint(data.length),bytes,uint(crc32(bytes))]);
  }
  const raw=new Uint8Array(h*(w*4+1));
  for(let y=0;y<h;y++)raw.set(rgba.subarray(y*w*4,(y+1)*w*4),1+y*(w*4+1));
  return join([new Uint8Array([137,80,78,71,13,10,26,10]),
    chunk('IHDR',join([uint(w),uint(h),new Uint8Array([8,6,0,0,0])])),
    chunk('IDAT',compress(raw)),chunk('IEND',new Uint8Array())]);
}
// Keep compressed entries as Blobs for large downloads. The synchronous
// project exporter still produces a contiguous Uint8Array.
class ZipWriter{
  constructor(){
    this.body=[];this.central=[];this.at=0;this.size=0;
  }
  async addCompressed(name,bytes){
    let stream;
    try{stream=new CompressionStream('deflate-raw');}catch{
      this.add(name,bytes);return;
    }
    const blob=await new Response(new Blob([bytes]).stream().pipeThrough(stream)).blob();
    this.add(name,bytes,blob);
  }
  add(name,data,deflated=null){
    const path=utf8(name),b=typeof data==='string'?utf8(data):data;
    const size=deflated?deflated.size:b.length;
    if(path.length>65535||this.central.length>=2*65535||b.length>0xffffffff||
       this.at+this.size+size+2*path.length+98>0xffffffff)throw Error('Archive exceeds ZIP32 limits');
    const local=new Uint8Array(30),dir=new Uint8Array(46);
    const l=view(local),d=view(dir);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,2048,true);
    l.setUint16(8,deflated?8:0,true);
    l.setUint16(12,33,true);l.setUint32(14,crc32(b),true);
    l.setUint32(18,size,true);l.setUint32(22,b.length,true);l.setUint16(26,path.length,true);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);
    dir.set(local.subarray(4),6);d.setUint32(42,this.at,true);
    this.body.push(local,path,deflated||b);this.central.push(dir,path);
    this.at+=30+path.length+size;this.size+=46+path.length;
  }
  finish(asBlob=false){
    const {body,central,at,size}=this;
    const end=new Uint8Array(22),e=view(end);
    e.setUint32(0,0x06054b50,true);e.setUint16(8,central.length/2,true);e.setUint16(10,central.length/2,true);
    e.setUint32(12,size,true);e.setUint32(16,at,true);
    const parts=[...body,...central,end];
    return asBlob?new Blob(parts,{type:'application/zip'}):join(parts);
  }
}
function zip(files){
  const writer=new ZipWriter();
  for(const [name,data] of Object.entries(files))writer.add(name,data);
  return writer.finish();
}
async function unzip(b){
  const d=view(b),u=o=>d.getUint16(o,true),i=o=>d.getUint32(o,true);
  let end=b.length-22;
  while(end>=0&&end>=b.length-65557&&i(end)!==0x06054b50)end--;
  if(end<0||i(end)!==0x06054b50||u(end+10)>4096)throw Error('Invalid or oversized ZIP archive');
  let p=i(end+16),total=0;
  const all=Object.create(null);
  for(let j=0;j<u(end+10);j++){
    if(i(p)!==0x02014b50)throw Error('Invalid ZIP directory');
    const method=u(p+10),size=i(p+24),start=i(p+42);
    const name=text(b.subarray(p+46,p+46+u(p+28))).replace(/\\/g,'/');
    const offset=start+30+u(start+26)+u(start+28);
    let data=b.subarray(offset,offset+i(p+20));
    total+=size;
    if(total>96*1024*1024||i(start)!==0x04034b50||name.split('/').includes('..')||all[name])throw Error('Invalid ZIP entry');
    if(method===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      data=new Uint8Array(size);let pos=0;
      for(;;){
        const {done,value}=await stream.read();if(done)break;
        data.set(value,pos);pos+=value.length;
      }
      if(pos!==size)throw Error('Short ZIP entry');
    }else if(method!==0)throw Error('Use a stored or deflated ZIP');
    if(data.length!==size||crc32(data)!==i(p+16))throw Error('Damaged ZIP entry '+name);
    all[name]=data;
    p+=46+u(p+28)+u(p+30)+u(p+32);
  }
  const manifest=Object.keys(all).find(n=>/(^|\/)project\.json$/.test(n));
  if(!manifest)return all;
  const base=manifest.slice(0,-12);
  return Object.fromEntries(Object.entries(all).filter(([n])=>n.startsWith(base)).map(([n,v])=>[n.slice(base.length),v]));
}
const api={utf8,text,view,join,crc32,png,ZipWriter,zip,unzip};
if(typeof module!=='undefined')module.exports=api;else root.Binary=api;
})(globalThis);
