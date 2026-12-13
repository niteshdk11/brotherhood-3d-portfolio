import {useEffect,useState} from "react";
import {loadClip,waves} from "./IdlePicker";

const walks=["Walking","Walking Turn 180","Strut Walking"];
const idles={Nitesh:"Neutral Idle",Rakesh:"Neutral Idle"};
const defaults={"Nitesh":{"walk":"Walking","wave":"Waving","waveSpeed":0.8},"Rakesh":{"walk":"Walking","wave":"Waving Gesture","waveSpeed":1}};

export function useMotionOptions(greet, readyToPreload = true, loadRemoteConfig = false){
  const [config,setConfig]=useState(defaults);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{
    if(!loadRemoteConfig){setBusy(false);return;}
    const controller=new AbortController();
    fetch("/greeting.json",{cache:"no-store",signal:controller.signal})
      .then(r=>r.json()).then(data=>{
        if(!Object.keys(defaults).every(n=>walks.includes(data[n]?.walk)&&waves.includes(data[n]?.wave)&&Number.isFinite(data[n]?.waveSpeed)))throw Error();
        setConfig(data);
      }).catch(()=>{/* Keep built-in defaults silently */})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false)});
    return ()=>controller.abort();
  },[loadRemoteConfig]);
  async function save(){
    setBusy(true);
    setError("");
    try{
      const r=await fetch("/greeting.json",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(config)});
      if(!r.ok)throw Error();
      setConfig(await r.json());
      setSaved(true);
    }catch{setError("Save failed. Open the room on the local Vite server to save settings.")}
    finally{setBusy(false)}
  }
  const [moves,setMoves]=useState(null);
  useEffect(()=>{
    // Defer downloading the 3 greeting FBX clips until the visible room has finished loading
    if(!readyToPreload)return;
    let active=true;
    async function preload(){
      try{
        const loaded={};
        await Promise.all(Object.entries(config).map(async ([name,{walk,wave,waveSpeed}])=>{
          const [idle,step,hello]=await Promise.all([loadClip(idles[name]),walk===walks[0]?null:loadClip(walk),wave===waves[0]?null:loadClip(wave)]);
          loaded[name]={idle,turn:walk===walks[1]?step:null,strut:walk===walks[2]?step:null,wave:hello,waveSpeed};
        }));
        if(active)setMoves(loaded);
      }catch{/* Fallback handled on manual play */}
    }
    preload();
    return ()=>{active=false};
  },[config,readyToPreload]);
  const [target,setTarget]=useState("Nitesh");
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const people=target==="Both"?Object.keys(defaults):[target];
  function update(next){
    setConfig(next);
    setError("");
    setSaved(false);
  }
  function field(id,title,options){
    const value=config[people[0]][id];
    const mixed=people.some(n=>config[n][id]!==value);
    return <label>{title}
      <select aria-label={title} value={mixed?"":value} onChange={e=>{
        const next={...config};
        for(const n of people)next[n]={...config[n],[id]:id==="waveSpeed"?Number(e.target.value):e.target.value};
        update(next);
      }}>
        {mixed&&<option value="" disabled>Different choices</option>}
        {options.map(v=><option value={v} key={v}>{id==="waveSpeed"?v+"×":v}</option>)}
      </select>
    </label>
  }
  async function play(){
    if(busy)return;
    setBusy(true);
    setError("");
    try{
      const moves={};
      await Promise.all(Object.entries(config).map(async ([name,{walk,wave,waveSpeed}])=>{
        const [idle,step,hello]=await Promise.all([loadClip(idles[name]),walk===walks[0]?null:loadClip(walk),wave===waves[0]?null:loadClip(wave)]);
        moves[name]={idle,turn:walk===walks[1]?step:null,strut:walk===walks[2]?step:null,wave:hello,waveSpeed};
      }));
      setMoves(moves);
      greet(moves);
    }catch{setError("Could not load this motion. Try another option or reset.")}finally{setBusy(false)}
  }
  const controls=<aside className="motionOptions">
    <h2>Greeting animations</h2>
    <fieldset disabled={busy}>
      <label>Apply to<select aria-label="Apply to" value={target} onChange={e=>setTarget(e.target.value)}>
        <option>Nitesh</option><option>Rakesh</option><option>Both</option>
      </select></label>
      {field("walk","Walk",walks)}
      {field("wave","Wave",waves)}
      {field("waveSpeed","Wave speed",[.6,.7,.8,.9,1,1.1,1.2])}
      <button onClick={save}>{saved?"Saved to greeting.json":"Save settings"}</button>
      <div className="modes"><button onClick={()=>update(defaults)}>Reset</button>
        <button className="sayHi" onClick={play}>{busy?"Loading…":"Try greeting"}</button></div>
    </fieldset>
    {error&&<p role="alert">{error}</p>}
  </aside>;
  return {controls,play,busy,error,moves};
}
