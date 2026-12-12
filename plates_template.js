(function(){
var D=__DATA__;
var doc=document;
function pct(e,el,nw,nh){
  var r=el.getBoundingClientRect(),w=r.width,h=r.height;
  if(nw&&nh){var a=nw/nh;if(w/h>a){w=h*a;}else{h=w/a;}}
  var x=r.left+(r.width-w)/2,y=r.top+(r.height-h)/2;
  return [(e.clientX-x)/w*100,(e.clientY-y)/h*100];
}
function inside(p,b){return p[0]>=b[0]&&p[0]<=b[0]+b[2]&&p[1]>=b[1]&&p[1]<=b[1]+b[3];}
var css=0;
function style(){
  if(css)return;css=1;
  var s=doc.createElement('style');
  s.textContent='dialog.pl{margin:auto;inset:0;padding:0;border:0;border-radius:6px;background:#fff;}'+
    'dialog.pl::backdrop{background:rgba(0,0,0,.75);}'+
    '.pl-c{position:relative;width:min(80vw,320px);aspect-ratio:1;background:#fff;isolation:isolate;}'+
    '.pl-c svg{position:absolute;left:10%;top:10%;width:80%;height:80%;shape-rendering:crispEdges;}'+
    '.pl-a{color:#000;}.pl-b{color:#fff;mix-blend-mode:difference;}';
  doc.head.appendChild(s);
}
var NS='http://www.w3.org/2000/svg';
function layer(id,cls){
  var s=doc.createElementNS(NS,'svg'),u=doc.createElementNS(NS,'use');
  s.setAttribute('viewBox','0 0 '+D.m+' '+D.m);s.setAttribute('class',cls);
  s.setAttribute('aria-hidden','true');
  u.setAttribute('href',D.v+'#'+id);s.appendChild(u);return s;
}
function show(a,b){
  style();
  var d=doc.createElement('dialog'),c=doc.createElement('div');
  d.className='pl';c.className='pl-c';
  c.appendChild(layer(a,'pl-a'));c.appendChild(layer(b,'pl-b'));
  d.appendChild(c);doc.body.appendChild(d);
  d.addEventListener('click',function(){d.close();});
  d.addEventListener('close',function(){d.remove();});
  d.showModal();
}
var wide=window.matchMedia('(min-width: 1200px)');
doc.addEventListener('click',function(e){
  var i,p;
  if(wide.matches){
    var st=e.target.closest&&e.target.closest('.nf-stage');
    if(!st||(e.target.closest('a')))return;
    p=pct(e,st);
    for(i=0;i<D.b.length;i++){if(inside(p,D.b[i])){show(D.b[i][4],D.b[i][5]);return;}}
    return;
  }
  var f=e.target.closest&&e.target.closest('.nf-scene');
  if(!f)return;
  var g=f.querySelector('img'),k=f.getAttribute('data-scene');
  for(i=0;i<D.s.length;i++){
    if(D.s[i][0]!==k)continue;
    p=pct(e,g,g.naturalWidth,g.naturalHeight);
    if(inside(p,D.s[i].slice(1)))show(D.s[i][5],D.s[i][6]);
    return;
  }
});
function b64(s){var r=atob(s),u=new Uint8Array(r.length);for(var i=0;i<r.length;i++)u[i]=r.charCodeAt(i);return u;}
function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(x){return(x<16?'0':'')+x.toString(16);}).join('');}
var q=location.pathname.replace(/[^A-Za-z0-9]/g,'').toUpperCase();
if(q.length!==D.n||!new RegExp('^['+D.a+']+$').test(q)||!window.crypto||!crypto.subtle)return;
var C=crypto.subtle,enc=new TextEncoder();
C.importKey('raw',enc.encode(q),'PBKDF2',false,['deriveBits']).then(function(k){
  return C.deriveBits({name:'PBKDF2',salt:b64(D.k[0]),iterations:D.k[1],hash:'SHA-256'},k,256);
}).then(function(bits){
  return C.digest('SHA-256',bits).then(function(h){
    if(hex(h).slice(0,32)!==D.k[2])throw 0;
    return Promise.all([C.importKey('raw',bits,'AES-GCM',false,['decrypt']),
      fetch(D.k[3]).then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();})]);
  });
}).then(function(x){
  var all=new Uint8Array(x[1]);
  return C.decrypt({name:'AES-GCM',iv:all.slice(0,12)},x[0],all.slice(12));
}).then(function(plain){
  var u=new Uint8Array(plain),n=new DataView(plain).getUint32(0);
  var m=JSON.parse(new TextDecoder().decode(u.subarray(4,4+n))),o=4+n;
  var nf=doc.querySelector('.nf');if(!nf)return;
  doc.title=m.t;nf.innerHTML=m.h;
  Array.prototype.forEach.call(nf.querySelectorAll('[data-f]'),function(el){
    var f=m.f[el.getAttribute('data-f')];if(!f)return;
    var blob=new Blob([u.subarray(o+f[0],o+f[0]+f[1])],{type:f[2]});
    if(el.tagName==='A'){el.href=URL.createObjectURL(blob);el.setAttribute('download',f[3]);}
    else{var r=new FileReader();r.onload=function(){el.src=r.result;};r.readAsDataURL(blob);}
  });
}).catch(function(){});
})();
