// Staged exact-depth-nine subgroup bound and shared-axis total-length DFS.
import { initialize,initializeCorners,masks,maskRank,twistCoord,flipCoord,sliceCoord,rank,rotations,rotated,replay,solved } from './cube.ts';

export function deepen() {
  const t=initialize(),p=t.phaseOne;if(p.maximumDepth>=9)return p;
  const names=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
  const normals={U:[0,1,0],R:[1,0,0],F:[0,0,1],D:[0,-1,0],L:[-1,0,0],B:[0,0,-1]};
  const positions=names.map(n=>[0,1,2].map(k=>[...n].reduce((sum,f)=>sum+normals[f][k],0)));
  const slSym=new Uint16Array(16*495);
  for(let s=0;s<16;s++) {
    const map=positions.map(v=>{
      let [x,y,z]=v;if(s&4)x=-x;if(s&8)y=-y;for(let k=0;k<(s&3);k++)[x,z]=[z,-x];
      return positions.findIndex(w=>w[0]===x&&w[1]===y&&w[2]===z);
    });
    for(let sl=0;sl<495;sl++) {
      let mask=0;for(let j=0;j<12;j++)if(masks[sl]&(1<<j))mask|=1<<map[j];slSym[s*495+sl]=maskRank[mask];
    }
  }
  const repCo=new Uint16Array(p.classes),repSlice=new Uint16Array(p.classes),stabilizers=new Uint16Array(p.classes);
  for(let state=0;state<p.canonical.length;state++)if(!(p.canonical[state]&15)) {
    const cl=p.canonical[state]>>>4;repCo[cl]=(state/495)|0;repSlice[cl]=state%495;
  }
  const classMoves=new Uint32Array(p.classes*18),moveDelta=new Uint16Array(classMoves.length);
  for(let cl=0;cl<p.classes;cl++) {
    const co=repCo[cl],sl=repSlice[cl];let stabilizer=0;
    for(let s=0;s<16;s++)if(p.coSym[s*2187+co]===co&&slSym[s*495+sl]===sl)stabilizer|=1<<s;
    stabilizers[cl]=stabilizer;
    for(let m=0;m<18;m++) {
      const ns=t.slice[sl*18+m],code=p.canonical[t.twist[co*18+m]*495+ns];
      classMoves[cl*18+m]=code;moveDelta[cl*18+m]=p.eoDelta[(code&15)*495+ns];
    }
  }
  const frontier=new Uint32Array(8000000),distance=p.distance,bits9=new Uint32Array(p.bits8);
  let write=0,discovered=p.discovered;
  for(let word=0;word<p.bits8.length;word++) {
    let remaining=p.bits8[word]&~p.bits7[word];
    while(remaining) {
      const bit=remaining&-remaining;frontier[write++]=(word<<5)+31-Math.clz32(bit);remaining^=bit;
    }
  }
  if(write>frontier.length)throw new Error('Depth-eight frontier capacity exceeded');
  for(let read=0;read<write;read++) {
    const state=frontier[read],cl=state>>>11,eo=state&2047,ci=cl*18,ei=eo*18;
    for(let m=0;m<18;m++) {
      const code=classMoves[ci+m],sy=code&15,ncl=code>>>4;
      const ne=p.eoSym[sy*2048+t.flip[ei+m]]^moveDelta[ci+m],base=ncl*2048,next=base+ne;
      const word=next>>>5,bit=1<<(next&31);if(bits9[word]&bit)continue;
      bits9[word]|=bit;distance[next]=9;discovered++;
      if(stabilizers[ncl]!==1)for(let s=1;s<16;s++)if(stabilizers[ncl]&(1<<s)) {
        const image=base+(p.eoSym[s*2048+ne]^p.eoDelta[s*495+repSlice[ncl]]);
        const word=image>>>5,bit=1<<(image&31);if(bits9[word]&bit)continue;bits9[word]|=bit;distance[image]=9;discovered++;
      }
    }
  }
  p.maximumDepth=9;p.queued+=write;p.discovered=discovered;p.bits9=bits9;return p;
}

export function buildBits() {
  return deepen();
}

const orders=Array.from({length:7},(_,l)=>{
  const out=[],last=l-1;
  for(let face=0;face<6;face++)if(face!==last&&face!==last-3)for(let power=0;power<3;power++)out.push(face*3+power);
  return new Uint8Array(out);
});
export function createFinisher() {
  const t=initialize(),p=t.phaseOne,corners=initializeCorners();
  const tw=t.twist,fl=t.flip,sl=t.slice,cm=t.corner,ts=t.twistSlice,fs=t.flipSlice,tf=t.twistFlip;
  const lookup=p.lookup,eos=p.eoSym,prune=p.distance;
  const bits9=p.bits9,bits8=p.bits8;
  const cc=corners.canonical,cd=corners.distance,ct=corners.coSym;
  const map1=new Uint8Array(18),map2=new Uint8Array(18),path=new Uint8Array(32),coords=new Uint16Array(32*9);
  for(let m=0;m<18;m++){map1[m]=rotations[1].faces[(m/3)|0]*3+m%3;map2[m]=rotations[2].faces[(m/3)|0]*3+m%3;}
  let root,work,budget,stopped,answer;
  function dfs(cp,left,last,depth) {
    const base=depth*9;
    if(!(cp|coords[base]|coords[base+1]|coords[base+2])) {
      const moves=Array.from(path.subarray(0,depth));
      if(solved(replay(root,moves))){answer=moves;stopped=true;return;}
    }
    if(!left)return;
    const ai=coords[base]*18,bi=coords[base+1]*18,ci=coords[base+2]*18;
    const di=coords[base+3]*18,ei=coords[base+4]*18,fi=coords[base+5]*18;
    const gi=coords[base+6]*18,hi=coords[base+7]*18,ii=coords[base+8]*18;
    const pi=cp*18,moves=orders[last+1],dst=base+9,bitmap=left===10?bits9:left===9?bits8:null;let quota=budget-work;
    for(let k=0;k<moves.length;k++) {
      if(--quota<0){work=budget-quota;stopped=true;return;}
      const m=moves[k],na=tw[ai+m],np=cm[pi+m];
      if(left<=11) {
        const code=cc[np];if(cd[(code>>>4)*2187+ct[(code&15)*2187+na]]>=left)continue;
      }
      const nb=fl[bi+m],nc=sl[ci+m];
      if(left<=10) {
        if(left<=8&&(ts[na*495+nc]>=left||fs[nb*495+nc]>=left||tf[na*2048+nb]>=left))continue;
        const code=lookup[na*495+nc],index=(code&0x0fffffff)^eos[(code>>>28)*2048+nb];
        if(bitmap?!(bitmap[index>>>5]&(1<<(index&31))):prune[index]>=left)continue;
      }
      const m1=map1[m],nd=tw[di+m1],ne=fl[ei+m1],nf=sl[fi+m1];
      if(left<=10) {
        if(left<=8&&(ts[nd*495+nf]>=left||fs[ne*495+nf]>=left||tf[nd*2048+ne]>=left))continue;
        const code=lookup[nd*495+nf],index=(code&0x0fffffff)^eos[(code>>>28)*2048+ne];
        if(bitmap?!(bitmap[index>>>5]&(1<<(index&31))):prune[index]>=left)continue;
      }
      const m2=map2[m],ng=tw[gi+m2],nh=fl[hi+m2],ni=sl[ii+m2];
      if(left<=10) {
        if(left<=8&&(ts[ng*495+ni]>=left||fs[nh*495+ni]>=left||tf[ng*2048+nh]>=left))continue;
        const code=lookup[ng*495+ni],index=(code&0x0fffffff)^eos[(code>>>28)*2048+nh];
        if(bitmap?!(bitmap[index>>>5]&(1<<(index&31))):prune[index]>=left)continue;
      }
      coords[dst]=na;coords[dst+1]=nb;coords[dst+2]=nc;coords[dst+3]=nd;coords[dst+4]=ne;coords[dst+5]=nf;coords[dst+6]=ng;coords[dst+7]=nh;coords[dst+8]=ni;
      path[depth]=m;work=budget-quota;dfs(np,left-1,(m/3)|0,depth+1);
      if(stopped)return;quota=budget-work;
    }
    work=budget-quota;
  }
  return function search(cube,incumbent,limit) {
    root=cube;work=0;budget=limit;stopped=false;answer=null;
    for(let axis=0;axis<3;axis++) {
      const view=rotated(cube,rotations[axis]);
      coords[axis*3]=twistCoord(view);coords[axis*3+1]=flipCoord(view);coords[axis*3+2]=sliceCoord(view);
    }
    dfs(rank(cube.cp),incumbent-1,-1,0);return {moves:answer,work};
  };
}

export function finishSet(instances) {
  const eligible=instances.filter(row=>row.answer.length>=15&&row.answer.length<=16);
  if(!eligible.length)return;
  const request=row=>row.answer.length===16?20000000:8000000;
  const total=eligible.reduce((sum,row)=>sum+request(row),0),scale=Math.min(1,60000000/total);
  deepen();buildBits();const search=createFinisher();
  for(const row of eligible) {
    const found=search(row.cube,row.answer.length,Math.floor(request(row)*scale)).moves;
    if(found&&found.length<row.answer.length)row.answer=found;
  }
}
