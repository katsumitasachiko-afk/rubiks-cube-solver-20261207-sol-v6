// Runtime coset frontiers and a two-phase search scored after tail reduction.
import { initialize,initializeCorners,identity,turn,replay,solved,inverse,invertMoves,rotations,rotated,allowed,twistCoord,flipCoord,sliceCoord,pack,rank,maskRank,masks,simplify,P2,MOVES } from './cube.ts';
import { deepen,buildBits } from './finish.ts';
import { initializeEndings } from './endings.ts';
import { initializeBridges } from './bridge.ts';

export function buildFrontier(length,unique=true,shorter=false) {
  const t=initialize(),p=t.phaseOne,chunkSize=16384,wordChunks=[],cubeChunks=[],coordinateChunks=[];
  const path=new Uint8Array(length),stack=new Uint8Array((length+1)*40),seen=new Set();let count=0;
  for(let j=0;j<8;j++)stack[j]=j;for(let j=0;j<12;j++)stack[16+j]=j;
  function visit(depth,last,co,eo,sl) {
    if(depth<length) {
      for(let m=0;m<18;m++)if(allowed((m/3)|0,last))step(m,depth,co,eo,sl);
      return;
    }
    if(length>=3) {
      const code=p.canonical[co*495+sl],sy=code&15;
      const distance=p.distance[(code>>>4)*2048+(p.eoSym[sy*2048+eo]^p.eoDelta[sy*495+sl])];
      if(shorter?distance>=length:distance!==length)return;
      if(unique){const key=pack(co,eo,sl);if(seen.has(key))return;seen.add(key);}
    }
    const chunk=(count/chunkSize)|0,at=count%chunkSize;
    if(!at){wordChunks.push(new Uint8Array(chunkSize*length));cubeChunks.push(new Uint8Array(chunkSize*40));coordinateChunks.push(new Uint16Array(chunkSize*3));}
    wordChunks[chunk].set(path,at*length);cubeChunks[chunk].set(stack.subarray(depth*40,depth*40+40),at*40);count++;
    coordinateChunks[chunk][at*3]=co;coordinateChunks[chunk][at*3+1]=eo;coordinateChunks[chunk][at*3+2]=sl;
  }
  function step(m,depth,co,eo,sl) {
    const move=MOVES[m],src=depth*40,dst=src+40;path[depth]=m;
    for(let j=0;j<8;j++){const pos=move.cp[j];stack[dst+j]=stack[src+pos];stack[dst+8+j]=(stack[src+8+pos]+move.co[j])%3;}
    for(let j=0;j<12;j++){const pos=move.ep[j];stack[dst+16+j]=stack[src+16+pos];stack[dst+28+j]=stack[src+28+pos]^move.eo[j];}
    visit(depth+1,(m/3)|0,t.twist[co*18+m],t.flip[eo*18+m],t.slice[sl*18+m]);
  }
  for(const m of [3,6,12,15])step(m,0,0,0,0);
  const words=new Uint8Array(count*length),cubies=new Uint8Array(count*40),coordinates=new Uint16Array(count*3);
  for(let chunk=0;chunk<wordChunks.length;chunk++){
    const size=Math.min(chunkSize,count-chunk*chunkSize);words.set(wordChunks[chunk].subarray(0,size*length),chunk*chunkSize*length);cubies.set(cubeChunks[chunk].subarray(0,size*40),chunk*chunkSize*40);
    coordinates.set(coordinateChunks[chunk].subarray(0,size*3),chunk*chunkSize*3);
  }
  return {length,count,words,cubies,coordinates};
}

// Complete canonical geodesic words without retaining per-word cubie objects.
// Two bounded traversals allocate exact-sized typed arrays, with no Set/chunks.
function buildPackedFrontier(length) {
  const t=initialize(),p=t.phaseOne;let count=0,codes,coordinates,write=false;
  function visit(depth,last,co,eo,sl,word) {
    if(depth===length) {
      const code=p.lookup[co*495+sl],index=(code&0x0fffffff)^p.eoSym[(code>>>28)*2048+eo];
      if(p.distance[index]!==length)return;
      if(write){codes[count]=word;coordinates[count*3]=co;coordinates[count*3+1]=eo;coordinates[count*3+2]=sl;}
      count++;return;
    }
    const moves=depth?moveOrders[0][last+1]:[3,6,12,15];
    for(const m of moves)visit(depth+1,(m/3)|0,t.twist[co*18+m],t.flip[eo*18+m],t.slice[sl*18+m],word*18+m);
  }
  visit(0,-1,0,0,0,0);codes=new Uint32Array(count);coordinates=new Uint16Array(count*3);count=0;write=true;
  visit(0,-1,0,0,0,0);return {length,count,codes,coordinates};
}

export function buildCompactFrontier(length=6) {
  const raw=buildPackedFrontier(length),width=1<<Math.ceil(Math.log2(raw.count*2)),keys=new Uint32Array(width),mask=width-1,indices=new Uint32Array(raw.count);let count=0;
  for(let at=0;at<raw.count;at++) {
    const ci=at*3,key=pack(raw.coordinates[ci],raw.coordinates[ci+1],raw.coordinates[ci+2])+1;
    let h=Math.imul(key^(key>>>16),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);let slot=(h^(h>>>16))&mask;
    while(keys[slot]&&keys[slot]!==key)slot=(slot+1)&mask;
    if(keys[slot])continue;keys[slot]=key;indices[count++]=at;
  }
  const words=new Uint8Array(count*length),coordinates=new Uint16Array(count*3),cubies=new Uint8Array(count*20),stack=new Uint8Array((length+1)*40),path=new Uint8Array(length);
  for(let j=0;j<8;j++)stack[j]=j;for(let j=0;j<12;j++)stack[16+j]=j;
  for(let at=0;at<count;at++) {
    const original=indices[at];let code=raw.codes[original];
    let prefix=length;
    for(let j=length-1;j>=0;j--){const m=code%18;if(path[j]!==m)prefix=j;path[j]=m;code=Math.floor(code/18);}
    words.set(path,at*length);coordinates.set(raw.coordinates.subarray(original*3,original*3+3),at*3);
    for(let depth=prefix;depth<length;depth++) {
      const move=MOVES[path[depth]],src=depth*40,dst=src+40;
      for(let j=0;j<8;j++){const pos=move.cp[j];stack[dst+j]=stack[src+pos];stack[dst+8+j]=(stack[src+8+pos]+move.co[j])%3;}
      for(let j=0;j<12;j++){const pos=move.ep[j];stack[dst+16+j]=stack[src+16+pos];stack[dst+28+j]=stack[src+28+pos]^move.eo[j];}
    }
    const base=length*40;for(let j=0;j<8;j++)cubies[at*20+j]=stack[base+j]+8*stack[base+8+j];
    for(let j=0;j<12;j++)cubies[at*20+8+j]=stack[base+16+j]+12*stack[base+28+j];
  }
  return {length,count,words,coordinates,cubies,stride:20};
}

const moveOrders=Array.from({length:3},(_,order)=>Array.from({length:7},(_,l)=>{
  const out=[],last=l-1;
  for(let fi=0;fi<6;fi++) {
    const face=order===2?(fi+2)%6:order?5-fi:fi;
    if(face!==last&&face!==last-3)for(let power=0;power<3;power++)out.push(face*3+(order===2?2-power:power));
  }
  return new Uint8Array(out);
}));
const phaseTwoOrders=Array.from({length:3},(_,order)=>Array.from({length:7},(_,l)=>{
  const out=[],last=l-1;
  for(let ki=0;ki<10;ki++){const k=order===2?(ki+4)%10:order?9-ki:ki,face=(P2[k]/3)|0;if(face!==last&&face!==last-3)out.push(k);}
  return new Uint8Array(out);
}));
const edgeMoves=new Uint8Array(MOVES.flatMap(m=>m.ep)),faces=new Uint8Array(Array.from({length:18},(_,m)=>(m/3)|0));
const p2Mask=P2.reduce((mask,m)=>mask|(1<<m),0);

export function extendFrontier(parent,powers=[0]) {
  const t=initialize(),p=t.phaseOne,chunkSize=32768,chunks=[];let count=0;
  for(let at=0;at<parent.count;at++) {
    const ci=at*3,co=parent.coordinates[ci],eo=parent.coordinates[ci+1],sl=parent.coordinates[ci+2],last=faces[parent.words[at*parent.length+parent.length-1]];
    for(let face=0;face<6;face++)if(allowed(face,last))for(const power of powers) {
      const m=face*3+power,nco=t.twist[co*18+m],neo=t.flip[eo*18+m],nsl=t.slice[sl*18+m];
      const code=p.lookup[nco*495+nsl],index=(code&0x0fffffff)^p.eoSym[(code>>>28)*2048+neo];
      if(p.distance[index]!==parent.length+1)continue;
      const chunk=(count/chunkSize)|0,offset=count%chunkSize;if(!offset)chunks.push({parents:new Uint32Array(chunkSize),moves:new Uint8Array(chunkSize),coords:new Uint16Array(chunkSize*3)});
      chunks[chunk].parents[offset]=at;chunks[chunk].moves[offset]=m;chunks[chunk].coords[offset*3]=nco;chunks[chunk].coords[offset*3+1]=neo;chunks[chunk].coords[offset*3+2]=nsl;count++;
    }
  }
  const parents=new Uint32Array(count),moves=new Uint8Array(count),coordinates=new Uint16Array(count*3);
  for(let chunk=0;chunk<chunks.length;chunk++) {
    const offset=chunk*chunkSize,size=Math.min(chunkSize,count-offset),data=chunks[chunk];parents.set(data.parents.subarray(0,size),offset);moves.set(data.moves.subarray(0,size),offset);coordinates.set(data.coords.subarray(0,size*3),offset*3);
  }
  return {length:parent.length+1,count,parent,parents,moves,coordinates};
}

export function createTailFilter(frontier,maximum=null) {
  const t=initialize(),p=t.phaseOne,coordinates=frontier.coordinates;
  const bitmap=maximum===6?p.bits6:maximum===7?p.bits7:maximum===8?p.bits8:null;
  const coMap=new Uint16Array(2187),eoMap=new Uint16Array(2048),slMap=new Uint16Array(495);let previous;
  return function lower(cube,at) {
    if(cube!==previous) {
      for(let value=0;value<2187;value++) {let co=0;for(let j=6;j>=0;j--)co=co*3+(t.coDigits[value*8+cube.cp[j]]+cube.co[j])%3;coMap[value]=co;}
      for(let value=0;value<2048;value++) {let eo=0;for(let j=10;j>=0;j--)eo=eo*2+(t.eoDigits[value*12+cube.ep[j]]^cube.eo[j]);eoMap[value]=eo;}
      for(let value=0;value<495;value++) {let mask=0;for(let j=0;j<12;j++)if(masks[value]&(1<<cube.ep[j]))mask|=1<<j;slMap[value]=maskRank[mask];}
      previous=cube;
    }
    const base=at*3,co=coMap[coordinates[base]],eo=eoMap[coordinates[base+1]],sl=slMap[coordinates[base+2]];
    const code=p.lookup[co*495+sl],index=(code&0x0fffffff)^p.eoSym[(code>>>28)*2048+eo];
    if(bitmap&&!(bitmap[index>>>5]&(1<<(index&31))))return maximum+1;
    return p.distance[index];
  };
}

export function createTailSearch(order=0,bridge=null,partition=false,terminal=false,maximumPhase=18,flipFirst=false) {
  const t=initialize(),p=t.phaseOne,corners=initializeCorners(),maximum=p.maximumDepth+1;
  const tw=t.twist,fl=t.flip,sl=t.slice,cpMoves=t.corner,c2=t.corner2,e2=t.edge2,s2=t.slice2;
  const ts=t.twistSlice,fs=t.flipSlice,tf=t.twistFlip,cs=t.cornerSlice,es=t.edgeSlice;
  const canon=p.canonical,lookup=p.lookup,eos=p.eoSym,eod=p.eoDelta,prune=p.distance,bits9=p.bits9,bits8=p.bits8,bits7=p.bits7,bits6=p.bits6;
  const cc=corners.canonical,cd=corners.distance,ct=corners.coSym;
  const orders=moveOrders[order],secondOrders=phaseTwoOrders[order];
  const terminalLength=terminal===true?3:Number(terminal),endings=terminal?initializeEndings(terminalLength).table:null;
  const prefixes=[];
  if(partition) {
    function visit(path,last) {
      if(path.length===Number(partition)){prefixes.push(path);return;}
      for(const m of orders[last+1])visit(path.concat(m),faces[m]);
    }
    visit([],-1);
  }
  const path1=new Uint8Array(32),path2=new Uint8Array(32),edges=new Uint8Array(32*12),rootCorners=new Uint8Array(8),childWords=new Uint8Array(16),childCubies=new Uint8Array(40);
  let validEdges,work,work2,endpoints,reachedDepth,answer,bound,finalBound,budget,stopped,tailWords,tailOffset,tailLength,phaseDepth,ties,selected;
  function dfs2(c,e,s,left,last,depth) {
    if(!left) {
      if(c||e||s)return false;
      const raw=Array.from(path1.subarray(0,phaseDepth)).concat(Array.from(path2.subarray(0,depth)));
      for(let j=0;j<tailLength;j++)raw.push(tailWords[tailOffset+j]+(flipFirst&&j===0?2:0));
      const candidate=simplify(raw);if(candidate.length>=finalBound){ties++;return false;}
      selected=candidate;return true;
    }
    const ci=c*10,ei=e*10,si=s*10,moves=secondOrders[last+1];let quota=budget-work,pending=0;
    for(let ki=0;ki<moves.length;ki++) {
      if(--quota<0){work=budget-quota;work2+=pending;stopped=true;return false;}pending++;
      const k=moves[ki],nc=c2[ci+k],ne=e2[ei+k],ns=s2[si+k];
      if(cs[nc*24+ns]>=left||es[ne*24+ns]>=left)continue;
      const m=P2[k];path2[depth]=m;work=budget-quota;work2+=pending;pending=0;
      if(dfs2(nc,ne,ns,left-1,faces[m],depth+1))return true;
      if(stopped)return false;quota=budget-work;
    }
    work=budget-quota;work2+=pending;return false;
  }
  function finish(c,depth,last) {
    if(depth&&(p2Mask&(1<<path1[depth-1])))return;
    endpoints++;
    for(let d=validEdges;d<depth;d++) {
      const src=d*12,dst=src+12,mi=path1[d]*12;
      for(let j=0;j<12;j++)edges[dst+j]=edges[src+edgeMoves[mi+j]];
    }
    validEdges=depth;phaseDepth=depth;
    const e=rank(edges,depth*12,8),s=rank(edges,depth*12+8,4,8),lower=Math.max(cs[c*24+s],es[e*24+s]);
    let maximumLength=Math.min(18,bound-depth-1);
    if(bridge&&lower<=bridge.maximumDepth) {
      const word=bridge.get(c,e,s);
      if(word) {
        const middle=bridge.moves(word);
        if(middle.length<=maximumLength) {
          const raw=Array.from(path1.subarray(0,depth)).concat(middle);
          for(let j=0;j<tailLength;j++)raw.push(tailWords[tailOffset+j]+(flipFirst&&j===0?2:0));
          const candidate=simplify(raw);
          if(candidate.length<finalBound){answer=candidate;finalBound=answer.length;bound=finalBound-tailLength+1;maximumLength=Math.min(18,bound-depth-1);}
        }
      } else if(maximumLength<=bridge.maximumDepth)return;
    }
    for(let length=lower;length<=maximumLength;length++) {
      if(dfs2(c,e,s,length,last,0)){answer=selected;finalBound=answer.length;bound=finalBound-tailLength+1;break;}
      if(stopped)break;
    }
  }
  function dfs1(co,eo,slice,cp,left,last,depth) {
    if(!left){if(!co&&!eo&&!slice)finish(cp,depth,last);return;}
    if(endings&&left===terminalLength) {
      const words=endings.get(pack(co,eo,slice));if(!words)return;
      for(let at=0;at<words.length;at+=terminalLength) {
        if(!allowed(faces[words[at]],last))continue;
        if(++work>budget){stopped=true;return;}
        let ncp=cp;for(let j=0;j<terminalLength;j++){const m=words[at+j];path1[depth+j]=m;ncp=cpMoves[ncp*18+m];}
        if(validEdges>depth)validEdges=depth;
        finish(ncp,depth+terminalLength,faces[words[at+terminalLength-1]]);if(stopped)return;
      }
      return;
    }
    const ci=co*18,ei=eo*18,si=slice*18,pi=cp*18,moves=orders[last+1],bitmap=left===10?bits9:left===9?bits8:left===8?bits7:left===7?bits6:null;
    let quota=budget-work;
    for(let mi=0;mi<moves.length;mi++) {
      if(--quota<0){work=budget-quota;stopped=true;return;}
      const m=moves[mi],nc=tw[ci+m],ne=fl[ei+m],ns=sl[si+m];
      if(left===1) {
        if((nc|ne|ns)||(p2Mask&(1<<m)))continue;
        if(validEdges>depth)validEdges=depth;work=budget-quota;path1[depth]=m;finish(cpMoves[pi+m],depth+1,faces[m]);
        if(stopped)return;quota=budget-work;continue;
      }
      if(left<=maximum) {
        if(left<=7&&(ts[nc*495+ns]>=left||fs[ne*495+ns]>=left||tf[nc*2048+ne]>=left))continue;
        const code=lookup[nc*495+ns],index=(code&0x0fffffff)^eos[(code>>>28)*2048+ne];
        if(bitmap?!(bitmap[index>>>5]&(1<<(index&31))):prune[index]>=left)continue;
      }
      const ncp=cpMoves[pi+m];
      if(bound-depth-2<11) {
        const code=cc[ncp];if(cd[(code>>>4)*2187+ct[(code&15)*2187+nc]]>=bound-depth-1)continue;
      }
      if(validEdges>depth)validEdges=depth;
      path1[depth]=m;work=budget-quota;dfs1(nc,ne,ns,ncp,left-1,faces[m],depth+1);
      if(stopped)return;quota=budget-work;
    }
    work=budget-quota;
  }
  return function search(cube,incumbent,limit,frontier,at,minimum=0) {
    tailWords=frontier.words;tailLength=frontier.length;tailOffset=at*tailLength;
    let a=frontier.cubies,offset=at*40;
    if(frontier.stride===20) {
      for(let j=0;j<8;j++){const value=a[at*20+j];childCubies[j]=value%8;childCubies[8+j]=(value/8)|0;}
      for(let j=0;j<12;j++){const value=a[at*20+8+j];childCubies[16+j]=value%12;childCubies[28+j]=(value/12)|0;}
      a=childCubies;offset=0;
    }
    if(frontier.parent) {
      const parent=frontier.parent,parentAt=frontier.parents[at],move=MOVES[frontier.moves[at]],src=parentAt*40;
      childWords.set(parent.words.subarray(parentAt*parent.length,(parentAt+1)*parent.length));childWords[parent.length]=frontier.moves[at];
      for(let j=0;j<8;j++){const pos=move.cp[j];childCubies[j]=parent.cubies[src+pos];childCubies[8+j]=(parent.cubies[src+8+pos]+move.co[j])%3;}
      for(let j=0;j<12;j++){const pos=move.ep[j];childCubies[16+j]=parent.cubies[src+16+pos];childCubies[28+j]=parent.cubies[src+28+pos]^move.eo[j];}
      tailWords=childWords;tailOffset=0;a=childCubies;offset=0;
    }
    let co=0,eo=0,mask=0;
    for(let j=6;j>=0;j--)co=co*3+(a[offset+8+cube.cp[j]]+cube.co[j])%3;
    for(let j=10;j>=0;j--)eo=eo*2+(a[offset+28+cube.ep[j]]^cube.eo[j]);
    const correction=flipFirst?MOVES[tailWords[tailOffset]+1]:null;
    for(let j=0;j<12;j++){const original=a[offset+16+cube.ep[j]],value=correction?correction.ep[original]:original;edges[j]=value;if(value>=8)mask|=1<<j;}
    const slice=maskRank[mask],code=canon[co*495+slice],sy=code&15;
    const lower=prune[(code>>>4)*2048+(eos[sy*2048+eo]^eod[sy*495+slice])];
    if(lower>maximumPhase)return {moves:null,work:0,work2:0,endpoints:0,reachedDepth:0,ties:0};
    for(let j=0;j<8;j++){const value=a[offset+cube.cp[j]];rootCorners[j]=correction?correction.cp[value]:value;}
    const cp=rank(rootCorners);
    validEdges=0;work=0;work2=0;endpoints=0;reachedDepth=0;ties=0;answer=null;finalBound=incumbent;bound=incumbent-tailLength+1;budget=limit;stopped=false;
    if(partition) {
      let totalWork=0;const share=Math.floor(limit/prefixes.length);
      for(const prefix of prefixes) {
        work=0;budget=share;stopped=false;validEdges=0;
        let nc=co,ne=eo,ns=slice,ncp=cp;
        for(let j=0;j<prefix.length;j++){const m=prefix[j];path1[j]=m;nc=tw[nc*18+m];ne=fl[ne*18+m];ns=sl[ns*18+m];ncp=cpMoves[ncp*18+m];}
        const code=lookup[nc*495+ns],index=(code&0x0fffffff)^eos[(code>>>28)*2048+ne],start=prune[index]+prefix.length;
        for(let depth=Math.max(start,minimum);depth<=Math.min(maximumPhase,bound-1)&&work<budget;depth++) {
          reachedDepth=Math.max(reachedDepth,depth);
          if(++work>budget)break;
          dfs1(nc,ne,ns,ncp,depth-prefix.length,faces[prefix.at(-1)],prefix.length);if(stopped)break;
        }
        totalWork+=work;
      }
      work=totalWork;
    } else for(let depth=Math.max(lower,minimum);depth<=Math.min(maximumPhase,bound-1)&&work<budget;depth++) {
      reachedDepth=depth;dfs1(co,eo,slice,cp,depth,-1,0);if(stopped)break;
    }
    return {moves:answer,work,work2,endpoints,reachedDepth,ties};
  };
}

let frontiers;
export function finishTailSet(instances) {
  if(!instances.some(row=>row.answer.length>=18))return;
  deepen();buildBits();
  frontiers??=[2,3,4].map(length=>buildFrontier(length));
  const search=createTailSearch(),inverseLimits=[50000,5000,512],forwardLimits=[10000,2500];
  for(let side=1;side>=0;side--)for(let family=0;family<(side?frontiers.length:forwardLimits.length);family++) {
    const frontier=frontiers[family],eligible=instances.filter(row=>row.answer.length>=18);
    if(!eligible.length)break;
    // Reserve the possible budget-plus-one candidate for every forward call.
    const limit=side?inverseLimits[family]:Math.max(0,Math.min(forwardLimits[family],Math.floor(50000000/(eligible.length*3*frontier.count))-1));
    for(const row of eligible)for(const rotation of rotations) {
      const view=rotated(row.cube,rotation),cube=side?inverse(view):view;
      for(let at=0;at<frontier.count&&row.answer.length>=18;at++) {
        const result=search(cube,row.answer.length,limit,frontier,at);
        if(result.moves) {
          const moves=(side?invertMoves(result.moves):result.moves).map(m=>rotation.back[(m/3)|0]*3+m%3);
          if(moves.length<row.answer.length) {
            if(!solved(replay(row.cube,moves)))throw new Error('Tail solution replay failed');
            row.answer=moves;
          }
        }
      }
    }
  }
}

export function finishBalancedSet(instances) {
  const eligible=instances.filter(row=>row.answer.length>=18);if(!eligible.length)return;
  deepen();const frontier=buildCompactFrontier(6),filter=createTailFilter(frontier,7),plans=[];
  let count=0;
  for(const side of [1,0])for(const row of eligible)for(const rotation of rotations) {
    const view=rotated(row.cube,rotation),cube=side?inverse(view):view,ats=[];
    for(let at=0;at<frontier.count;at++)if(filter(cube,at)<=7)ats.push(at);
    plans.push({side,row,rotation,cube,ats});count+=ats.length;
  }
  if(!count)return;
  const limit=Math.max(0,Math.min(50000,Math.floor(50000000/count)-1)),search=createTailSearch(0,initializeBridges(),false,true,7);
  for(const {side,row,rotation,cube,ats} of plans)for(const at of ats) {
    if(row.answer.length<18)break;
    const result=search(cube,row.answer.length,limit,frontier,at);
    if(result.moves) {
      const moves=(side?invertMoves(result.moves):result.moves).map(m=>rotation.back[(m/3)|0]*3+m%3);
      if(moves.length<row.answer.length){if(!solved(replay(row.cube,moves)))throw new Error('Balanced solution replay failed');row.answer=moves;}
    }
  }
}
