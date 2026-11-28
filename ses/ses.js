/* Ders Bahçesi ses katmanı.
   Cümleler önceden ElevenLabs ile kaydedildi (ses/manifest.json: "dil|metin" -> dosya).
   Kaydı olan cümle bu dosyadan çalınır; olmayan (ör. sayıları her seferinde değişen sorular) cihazın kendi sesiyle okunur.
   İnternete hiçbir bilgi gönderilmez; yalnızca bu sitedeki ses dosyaları indirilir. */
(function(){
  'use strict';
  var me=document.currentScript,base=((me&&me.src)||'').replace(/ses\.js(\?.*)?$/,'');
  var map=null,ctx=null,cur=null,token=0,bufs={},log=new Map();
  try{fetch(base+'manifest.json').then(function(r){return r.ok?r.json():null}).then(function(m){map=m||null}).catch(function(){})}catch(e){}
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){} // iPhone sessiz modda da duyulsun
  var norm=function(t){return String(t).replace(/\s+/g,' ').trim()};
  function ac(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume()}catch(e){}return ctx}
  ['pointerdown','touchend','keydown'].forEach(function(ev){document.addEventListener(ev,ac,{capture:true})});
  function load(file){
    if(bufs[file])return bufs[file];
    return bufs[file]=fetch(base+file).then(function(r){if(!r.ok)throw new Error(r.status);return r.arrayBuffer()})
      .then(function(a){return new Promise(function(res,rej){ac().decodeAudioData(a,res,rej)})})
      .catch(function(e){delete bufs[file];throw e});
  }
  function stop(){token++;try{if(cur)cur.stop()}catch(e){}cur=null;try{if(window.speechSynthesis)speechSynthesis.cancel()}catch(e){}}
  /* segs: [{t:'metin',l:'tr'|'en'}]; o.fallback(seg,bitti) cihaz sesiyle okur; o.onEach(i), o.onEnd() */
  function speak(segs,o){
    o=o||{};stop();var my=token,i=0;
    segs=segs.map(function(s){return {t:norm(s.t),l:s.l||'tr'}}).filter(function(s){return s.t});
    function fb(s){
      if(my!==token)return;if(!o.fallback){nextSeg();return}
      var done=false,tm=setTimeout(fin,2000+s.t.length*120);
      function fin(){if(done)return;done=true;clearTimeout(tm);nextSeg()}
      try{o.fallback(s,fin)}catch(e){fin()}
    }
    function nextSeg(){
      if(my!==token)return;
      if(i>=segs.length){if(o.onEnd)o.onEnd();return}
      var s=segs[i],k=s.l+'|'+s.t;log.set(k,(log.get(k)||0)+1);
      var idx=i++;if(o.onEach)try{o.onEach(idx)}catch(e){}
      var file=map&&map[k];
      if(file&&ac()){
        load(file).then(function(b){
          if(my!==token)return;
          var src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);
          src.onended=function(){if(cur===src)cur=null;if(my===token)nextSeg()};
          cur=src;src.start(0);
        }).catch(function(){fb(s)});
        return;
      }
      /* tam kaydı yoksa: sayılar ve kalıp parçalarından birleştir */
      var parts=compose(s);
      if(parts&&ac()){
        Promise.all(parts.map(function(p){return p.f?loadTrim(p.f):Promise.resolve(null)})).then(function(bs){
          if(my!==token)return;
          var t=ctx.currentTime+0.02,last=null;
          bs.forEach(function(b,j){
            if(!b){t+=0.16;return} // yalnız noktalama: kısa duraklama
            var src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.start(t);t+=b.duration+0.05;last=src;
          });
          if(!last){nextSeg();return}
          cur=last;last.onended=function(){if(cur===last)cur=null;if(my===token)nextSeg()};
        }).catch(function(){fb(s)});
        return;
      }
      fb(s);
    }
    nextSeg();
  }
  /* "53 artı 6 kaç eder?" -> ["53","artı","6","kaç eder?"]; hepsinin kaydı varsa dosya listesi döner */
  var NUM=/(\d+(?:'[a-zçğıöşüâîû]+)?)/i;
  function compose(s){
    if(!map||!/\d/.test(s.t))return null;
    var out=[],ps=s.t.split(NUM);
    for(var j=0;j<ps.length;j++){
      var p=ps[j].trim();if(!p)continue;
      if(!/[0-9A-Za-zÇĞİÖŞÜçğıöşüâîû]/.test(p)){out.push({f:null});continue}
      var f=map[s.l+'|'+p];if(!f)return null;out.push({f:f});
    }
    return out.length?out:null;
  }
  /* parçaların başındaki ve sonundaki sessizliği kırp */
  var trims={};
  function loadTrim(file){
    if(trims[file])return trims[file];
    return trims[file]=load(file).then(function(b){
      var d=b.getChannelData(0),n=d.length,th=0.015,a=0,z=n-1;
      while(a<n&&Math.abs(d[a])<th)a++;while(z>a&&Math.abs(d[z])<th)z--;
      var pad=Math.floor(b.sampleRate*0.03);a=Math.max(0,a-pad);z=Math.min(n-1,z+pad);
      if(z<=a)return b;
      var nb=ctx.createBuffer(b.numberOfChannels,z-a+1,b.sampleRate);
      for(var c=0;c<b.numberOfChannels;c++)nb.getChannelData(c).set(b.getChannelData(c).subarray(a,z+1));
      return nb;
    });
  }
  /* sık kullanılanları önceden indir */
  function warm(list){if(!map)return;list.forEach(function(s){var f=map[(s.l||'tr')+'|'+norm(s.t)];if(f&&ac())load(f).catch(function(){})})}
  window.SES={speak:speak,stop:stop,warm:warm,log:log,norm:norm,has:function(t,l){return !!(map&&map[(l||'tr')+'|'+norm(t)])},canSay:function(t,l){var s={t:norm(t),l:l||'tr'};return !!(map&&(map[s.l+'|'+s.t]||compose(s)))},get ready(){return !!map}};
})();
