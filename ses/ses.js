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
      }else fb(s);
    }
    nextSeg();
  }
  /* sık kullanılanları önceden indir */
  function warm(list){if(!map)return;list.forEach(function(s){var f=map[(s.l||'tr')+'|'+norm(s.t)];if(f&&ac())load(f).catch(function(){})})}
  window.SES={speak:speak,stop:stop,warm:warm,log:log,norm:norm,has:function(t,l){return !!(map&&map[(l||'tr')+'|'+norm(t)])},get ready(){return !!map}};
})();
