(function(){
var D=__DATA__;
var doc=document;
var NS='http://www.w3.org/2000/svg';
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
  s.textContent='dialog.pl{margin:auto;inset:0;padding:0;border:0;border-radius:6px;background:#fff;overflow:visible;}'+
    'dialog.pl::backdrop{background:rgba(0,0,0,.75);}'+
    '.pl-c{position:relative;width:min(80vw,320px);aspect-ratio:1;background:#fff;}'+
    '.pl-c svg{position:absolute;left:10%;top:10%;width:80%;height:80%;shape-rendering:crispEdges;color:#000;}'+
    '.pl-x{position:absolute;top:-14px;right:-14px;width:32px;height:32px;border-radius:50%;border:0;background:#222;color:#fff;font:20px/32px sans-serif;cursor:pointer;padding:0;}';
  doc.head.appendChild(s);
}
var shown=0;
function show(d){
  if(shown)return;
  shown=1;style();
  var dlg=doc.createElement('dialog'),c=doc.createElement('div'),
      s=doc.createElementNS(NS,'svg'),p=doc.createElementNS(NS,'path'),
      x=doc.createElement('button'),t=Date.now();
  dlg.className='pl';c.className='pl-c';
  s.setAttribute('viewBox','0 0 '+D.m+' '+D.m);s.setAttribute('aria-hidden','true');
  p.setAttribute('fill','currentColor');p.setAttribute('d',d);s.appendChild(p);
  x.className='pl-x';x.type='button';x.setAttribute('aria-label','Close');x.textContent='×';
  x.addEventListener('click',function(e){e.stopPropagation();dlg.close();});
  c.appendChild(s);c.appendChild(x);dlg.appendChild(c);doc.body.appendChild(dlg);
  dlg.addEventListener('click',function(){if(Date.now()-t>500)dlg.close();});
  dlg.addEventListener('close',function(){shown=0;dlg.remove();});
  dlg.showModal();
}
var found=[];
function ask(k,p){
  var i;
  for(i=0;i<found.length;i++){if(found[i].k===k&&inside(p,found[i].r)){show(found[i].d);return;}}
  fetch(D.u[0],{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({k:k,x:Math.round(p[0]*10)/10,y:Math.round(p[1]*10)/10})})
  .then(function(r){return r.json();}).then(function(j){
    if(!j||!j.d||!j.r)return;
    found.push({k:k,r:j.r,d:j.d});
    show(j.d);
  }).catch(function(){});
}
var wide=window.matchMedia('(min-width: 1200px)');
doc.addEventListener('click',function(e){
  if(shown)return;
  var p;
  if(wide.matches){
    var st=e.target.closest&&e.target.closest('.nf-stage');
    if(!st||e.target.closest('a'))return;
    ask('',pct(e,st));
    return;
  }
  var f=e.target.closest&&e.target.closest('.nf-scene');
  if(!f)return;
  var g=f.querySelector('img');
  if(!g)return;
  ask(f.getAttribute('data-scene')||'',pct(e,g,g.naturalWidth,g.naturalHeight));
});
var C=window.crypto&&crypto.subtle;
if(!C)return;
function unhex(h){var u=new Uint8Array(h.length/2);for(var i=0;i<u.length;i++)u[i]=parseInt(h.substr(i*2,2),16);return u;}
fetch(D.u[1],{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p:location.pathname})}).then(function(r){
  var k=r.headers.get('x-k');
  return r.arrayBuffer().then(function(buf){
    if(!r.ok||!k||k.length!==64)throw 0;
    return Promise.all([C.importKey('raw',unhex(k),'AES-GCM',false,['decrypt']),buf]);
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
