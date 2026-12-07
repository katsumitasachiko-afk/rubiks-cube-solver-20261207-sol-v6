// Exact short G1 bridges, generated from the identity during each execution.
import { initialize,P2,inverseMove } from './cube.ts';

let cached;
export function initializeBridges() {
  if(cached)return cached;
  const t=initialize(),width=1<<21,mask=width-1;
  const keys=new Float64Array(width),words=new Uint32Array(width);
  const queue=new Float64Array(500000),paths=new Uint32Array(queue.length);
  const corner=t.corner2,edge=t.edge2,slice=t.slice2;
  const inverse=P2.map(m=>inverseMove(m));
  function slot(key) {
    let hash=(key>>>0)^Math.imul((key/4294967296)|0,0x9e3779b9);
    hash=Math.imul(hash^(hash>>>16),0x85ebca6b);hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
    let at=(hash^(hash>>>16))&mask;
    while(words[at]&&keys[at]!==key)at=(at+1)&mask;
    return at;
  }
  let read=0,write=1,count=1,end=1;
  const histogram=[1];queue[0]=0;paths[0]=1;words[slot(0)]=1;
  for(let depth=1;depth<=7;depth++) {
    let found=0;
    while(read<end) {
      const key=queue[read],word=paths[read++],s=key%24,ce=(key-s)/24,e=ce%40320,c=(ce-e)/40320;
      const ci=c*10,ei=e*10,si=s*10;
      for(let k=0;k<10;k++) {
        const next=(corner[ci+k]*40320+edge[ei+k])*24+slice[si+k],at=slot(next);
        if(words[at])continue;
        const code=word*10+k;keys[at]=next;words[at]=code;found++;count++;
        if(count>width*0.7)throw new Error('Short bridge table capacity exceeded');
        if(depth<7) {
          if(write>=queue.length)throw new Error('Short bridge frontier capacity exceeded');
          queue[write]=next;paths[write++]=code;
        }
      }
    }
    histogram.push(found);end=write;
  }
  function get(c,e,s) {return words[slot((c*40320+e)*24+s)];}
  function moves(word) {
    const out=[];
    while(word>1){const k=word%10;out.push(inverse[k]);word=(word-k)/10;}
    return out;
  }
  cached={get,moves,count,histogram,maximumDepth:7,bytes:keys.byteLength+words.byteLength};
  return cached;
}
