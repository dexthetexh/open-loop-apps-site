// Extracts Packet Runner's generator code and checks every packet type against Node's own IPv6 parser (WHATWG URL)
import fs from 'node:fs';
const html=fs.readFileSync(process.argv[2]||new URL("../public/play/packet-runner/index.html",import.meta.url),'utf8');
const js=html.slice(html.indexOf('const I2='),html.indexOf('/* audio */'));
const secsSrc=html.slice(html.indexOf('const EASE='),html.indexOf('/* game */'));
const api=new Function(js+secsSrc+';return{makeQ,make6,secs,types,types6,prefixes}')();
const canon=a=>{try{return new URL('http://['+a+']/').hostname.slice(1,-1)}catch{return null}};
const expand=a=>{const c=canon(a);if(c===null)return null;let [l,r]=c.includes('::')?c.split('::'):[c,null];
  const L=l?l.split(':'):[],R=r===null?[]:(r?r.split(':'):[]);const z=r===null?[]:Array(8-L.length-R.length).fill('0');
  return [...L,...z,...R].map(x=>x.padStart(4,'0')).join(':')};
const typeOf=a=>{const e=expand(a),h=e.split(':').map(x=>parseInt(x,16));
  if(h.every(x=>!x))return'Unspecified';if(h.slice(0,7).every(x=>!x)&&h[7]===1)return'Loopback';
  if((h[0]&0xff00)===0xff00)return'Multicast';if((h[0]&0xffc0)===0xfe80)return'Link-local';if((h[0]&0xfe00)===0xfc00)return'Unique local';
  if((h[0]&0xe000)===0x2000)return'Global unicast';return'?'};
const netOf=(a,p)=>{const h=expand(a).split(':').map(x=>parseInt(x,16));return h.map((x,i)=>{const b=Math.min(16,Math.max(0,p-16*i));return b?x&((0xffff<<(16-b))&0xffff):0})};
let fails=0,counts={};const fail=(m,q)=>{if(fails++<15)console.log('FAIL',m,JSON.stringify(q))};
for(let L=1;L<=12;L++)for(let n=0;n<4000;n++){
  const q=api.makeQ(L);const t=q.v6?q.ask:'v4';counts[L+':'+(q.v6?'v6':'v4')]=(counts[L+':'+(q.v6?'v6':'v4')]||0)+1;
  if(q.opts.length!==4||new Set(q.opts).size!==4||!q.opts.includes(q.ans))fail('opts',q);
  if(!q.v6)continue;
  if(L<3)fail('v6 too early',q);
  const others=q.opts.filter(o=>o!==q.ans);
  switch(q.ask){
    case'Full (expanded) form?':{const e=expand(q.top);if(e!==q.ans)fail('exp ans',q);
      for(const o of others)if(expand(o)===e&&/^([0-9a-f]{4}:){7}[0-9a-f]{4}$/.test(o))fail('exp distractor correct',q);break}
    case'Shortest valid form?':{const c=canon(q.top);if(c!==q.ans)fail('short ans',q);
      for(const o of others){const oc=canon(o);if(oc===c&&o.length<=q.ans.length)fail('short distractor also shortest',q)}break}
    case'Address type?':{if(typeOf(q.top)!==q.ans)fail('type',q);if(canon(q.top)!==q.top)fail('type not canonical',q);
      if(/^(2001:0?db8|3fff)/.test(q.top))fail('doc prefix',q);break}
    case'Network prefix?':{const[a,p]=q.top.split('/');const want=netOf(a,+p);if(canon(q.ans.split('/')[0])!==canon(want.map(x=>x.toString(16)).join(':'))||q.ans.split('/')[1]!==p)fail('net ans',q);
      if(canon(q.ans.split('/')[0])!==q.ans.split('/')[0])fail('net not canonical',q);
      for(const o of others){const[oa,op]=o.split('/');if(op===p&&canon(oa)===canon(q.ans.split('/')[0]))fail('net distractor correct',q)}break}
    case'How many subnets?':{const m=q.top.match(/^\/(\d+) → \/(\d+)$/);if(q.ans!==(2**(m[2]-m[1])).toLocaleString('en-US'))fail('sub',q);break}
    default:fail('unknown',q)}
}
console.log('fails',fails);process.exitCode=fails?1:0;console.log(counts);
for(let L=1;L<=8;L++)console.log('L'+L,api.secs(L).toFixed(2),'v6',api.secs(L,true).toFixed(2));
for(const ask of ['Full (expanded) form?','Shortest valid form?','Address type?','Network prefix?','How many subnets?']){
  for(let i=0;i<200;i++){const q=api.makeQ(6);if(q.ask===ask){console.log(ask,'|',q.top,'|',q.opts.join('  ;  '),'| ans',q.ans);break}}}
