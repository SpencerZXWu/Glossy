(function(Glossy) {
  function mount(target, {append, update}) {
    const box=document.createElement("section"); box.className="capture-session";
    box.innerHTML='<h3 data-i18n="capture.title"></h3><p class="hint" data-i18n="capture.hint"></p><div class="demo-actions"><select id="captureDuration" aria-label="Collection duration" data-i18n-aria-label="capture.duration"><option value="1" data-i18n="capture.one">1 min</option><option value="5" selected data-i18n="capture.five">5 min</option><option value="15" data-i18n="capture.fifteen">15 min</option></select><button type="button" id="captureStart" class="ghost" data-i18n="capture.start"></button><button type="button" id="capturePause" class="ghost" disabled></button><button type="button" id="captureStop" class="ghost" disabled data-i18n="capture.stop"></button></div><p id="captureStatus" class="hint" role="status"></p>';
    target.insertBefore(box,target.children[2]); Glossy.i18n.apply(box);
    const start=box.querySelector("#captureStart"), pause=box.querySelector("#capturePause"), stop=box.querySelector("#captureStop"), duration=box.querySelector("select"), status=box.querySelector("#captureStatus");
    const nav=document.querySelector('[data-page="collection"]');
    let state={active:false,paused:false}, timer=null, busy=false;
    const t=(key,...args)=>Glossy.i18n.t("capture."+key,...args);
    async function poll() {
      if(busy)return;busy=true;
      try {
        state=await Glossy.invoke("capture_poll");
        if(state.texts?.length){state.texts.forEach(append);update();}
        status.textContent=state.active?t(state.paused?"paused":"active",Math.ceil(state.remaining/60)):t(state.reason||"idle");
        if(state.active)status.removeAttribute("data-i18n");else status.setAttribute("data-i18n","capture."+(state.reason||"idle"));
        pause.setAttribute("data-i18n",state.paused?"capture.resume":"capture.pause");
        pause.textContent=t(state.paused?"resume":"pause");
        start.disabled=duration.disabled=state.active;pause.disabled=stop.disabled=!state.active;
        nav?.classList.toggle("capture-active",state.active);
        nav?.classList.toggle("capture-paused",state.active&&state.paused);
        if(nav){if(state.active)nav.title=status.textContent;else nav.removeAttribute("title");}
        if(state.active&&!timer)timer=setInterval(poll,500);
        if(!state.active&&timer){clearInterval(timer);timer=null;}
      }catch(error){status.textContent=Glossy.errorMessage(error);}
      finally{busy=false;}
    }
    const act=async(command,data)=>{
      while(busy)await new Promise(resolve=>setTimeout(resolve,25));
      start.disabled=pause.disabled=stop.disabled=true;
      try{await Glossy.invoke(command,data);}
      catch(error){status.textContent=Glossy.errorMessage(error);}
      finally{await poll();}
    };
    start.addEventListener("click",()=>act("capture_start",{minutes:Number(duration.value)}));
    pause.addEventListener("click",()=>act("capture_pause",{paused:!state.paused}));
    stop.addEventListener("click",()=>act("capture_stop"));
    poll();
  }
  Glossy.captureSession={mount};
})(window.Glossy=window.Glossy||{});
