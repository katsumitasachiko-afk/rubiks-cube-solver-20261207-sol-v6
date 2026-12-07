// Every canonical three-move entry into G1, indexed by its left coset.
import { identity,replay,inverse,allowed,twistCoord,flipCoord,sliceCoord,pack,P2 } from './cube.ts';
const cache=new Map();
export function initializeEndings(length=3) {
  if(cache.has(length))return cache.get(length);
  const groups=new Map(),subgroup=new Set(P2),goal=identity();let count=0;
  function visit(word,last) {
    if(word.length===length) {
      const cube=inverse(replay(goal,word)),key=pack(twistCoord(cube),flipCoord(cube),sliceCoord(cube));
      let group=groups.get(key);if(!group){group=[];groups.set(key,group);}
      group.push(...word);count++;return;
    }
    for(let m=0;m<18;m++)if(allowed((m/3)|0,last)&&!(word.length===length-1&&subgroup.has(m)))visit(word.concat(m),(m/3)|0);
  }
  visit([],-1);
  const table=new Map([...groups].map(([key,word])=>[key,new Uint8Array(word)]));
  const result={table,count,length};cache.set(length,result);return result;
}
