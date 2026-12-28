/** A middling pilot for the route tests: looks a second and a half ahead and picks the clearest heading. */
import {probe} from '../src/sky/flight.js'
// a middling pilot: looks ahead 1.3s along several headings
export function pilot(run){const s=run.s;let best=null,bs=-1e9
 const draft=run.drafts.find(d=>d.z<s.z-4&&!d.used), g=run.world.ground(s.x,s.z)
 const need=s.y-g
 for(const ix of [-1,-.5,0,.5,1])for(const iy of [-.7,0,.6]){
  let sc=0
  for(const t of [.35,.7,1.1,1.5]){const x=s.x+ix*(.62*s.v+9)*.85*Math.max(0,t-.12),y=s.y+(iy>0?iy*s.v*.42:iy*s.v*.5)*t-2*t,z=s.z-s.v*t
   if(Math.abs(x)>38)sc-=30
   if(y<run.world.ground(x,z)+2.5)sc-=60/t
   for(const h of run.hits){if(Math.abs(h.z-z)>22||Math.abs(h.x-x)>24)continue;const d=probe(h,x,y,z)[0];if(d<1.8)sc-=50/t;}
   for(const f of run.foes)if(!f.done)for(const p of f.parts)if(p.alive){const d=Math.hypot(p.x-x,p.y-y,p.z-z);if(d<4)sc-=30/t}}
  const t=1,x=s.x+ix*18,y=s.y+iy*12
  if(draft&&need<30){const T=Math.max(.5,(s.z-draft.z)/s.v);sc-=Math.abs(s.x+ix*18-draft.x)*(need<16?.9:.4)}
  else for(const p of run.stars){const dz=s.z-p.z;if(dz>5&&dz<45){sc-=0.05*Math.hypot(p.x-x,p.y-y)}}
  sc-=Math.abs(y-22)*.3+(iy>0&&s.v<20?14:0)
  if(sc>bs){bs=sc;best={x:ix,y:iy,tuck:false}}}
 return best}
