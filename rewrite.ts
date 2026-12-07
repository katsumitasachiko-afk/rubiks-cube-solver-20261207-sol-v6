// Shorten computed answers by deleting moves and joining two ordered insertions.
import { identity,multiply,inverse,turn,replay,solved,simplify } from './cube.ts';

function fingerprint(c) {
  let value=0x71294117;
  for(let j=0;j<8;j++)value=Math.imul(value^(c.cp[j]*3+c.co[j]+1),0x9e3779b1);
  for(let j=0;j<12;j++)value=Math.imul(value^(c.ep[j]*2+c.eo[j]+1),0x85ebca6b);
  return value>>>0;
}
function equal(a,b) {
  for(let j=0;j<8;j++)if(a.cp[j]!==b.cp[j]||a.co[j]!==b.co[j])return false;
  for(let j=0;j<12;j++)if(a.ep[j]!==b.ep[j]||a.eo[j]!==b.eo[j])return false;
  return true;
}

export function rewrite(cube,answer,limit=100000,removed=3) {
  const target=inverse(cube),deletions=[];let work=0,result=null;
  function check() {
    if(++work>limit)return;
    const deleted=new Set(deletions),skeleton=answer.filter((_,j)=>!deleted.has(j)),prefixes=[identity()];
    for(const m of skeleton)prefixes.push(turn(prefixes.at(-1),m));
    const residual=multiply(target,inverse(prefixes.at(-1))),insertions=[],table=new Map();
    for(let at=0;at<prefixes.length;at++) {
      const prefix=prefixes[at],back=inverse(prefix);
      for(let m=0;m<18;m++) {
        const state=multiply(turn(prefix,m),back),row={at,m,state},key=fingerprint(state);
        let group=table.get(key);if(!group){group=[];table.set(key,group);}group.push(row);insertions.push(row);
      }
    }
    for(const first of insertions) {
      const needed=multiply(inverse(first.state),residual),group=table.get(fingerprint(needed));if(!group)continue;
      for(const second of group)if(second.at>=first.at&&equal(needed,second.state)) {
        const moves=[];
        for(let at=0;at<=skeleton.length;at++){if(first.at===at)moves.push(first.m);if(second.at===at)moves.push(second.m);if(at<skeleton.length)moves.push(skeleton[at]);}
        const candidate=simplify(moves);
        if(candidate.length<answer.length&&solved(replay(cube,candidate))){result=candidate;return;}
      }
    }
  }
  function choose(start) {
    if(result||work>limit)return;
    if(deletions.length===removed){check();return;}
    for(let at=start;at<=answer.length-(removed-deletions.length);at++) {
      deletions.push(at);choose(at+1);deletions.pop();if(result||work>limit)return;
    }
  }
  choose(0);return {moves:result,work};
}
