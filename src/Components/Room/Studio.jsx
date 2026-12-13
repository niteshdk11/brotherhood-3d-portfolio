import {RoomCamera,useRoomCamera} from "./RoomCamera";
import {useMotionOptions} from "./MotionOptions";
import {useIdleChoice} from "./IdlePicker";
import {WALK_END,BOARD_IN_START,BOARD_OUT_END} from "./Greeting";
import {GreetingClouds} from "./GreetingClouds";
import {RoomLoader} from "./RoomLoader";
import {unlockRoomAudio,onAudioStateChange,playBubblePop} from "./RoomAudio";
import {portfolios} from "./portfolioData";
import { Suspense, useState, useEffect, useRef, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import { TransformControls, useProgress } from "@react-three/drei";
import * as Models from "./Models";
import "./studio.css";

const labels = Object.keys(Models).filter(name => name !== "Decor").sort();
const room = ["RoomLayout","Curtain","Whiteboard","TubeLight","ElectricalSystem","RoomLighting"];
const brother = labels.filter(n => n.startsWith("Brother") || ["BlueLED","PenHolder","Notebooks","MiniPC","SteelFlask","Tablet"].includes(n));
const sets = {
  Architecture: room,
  "Main setup": labels.filter(n => !room.includes(n) && !brother.includes(n) && !["Luggage","Backpack"].includes(n)),
  "Brother setup": brother,
  Accessories: ["Luggage","Backpack"]
};
const preset = {
  "layout": {
    "LeftDrawer": {},
    "Speaker": {
      "position": [
        1.4109159519270895,
        0.8550000190734863,
        -0.0703712334642803
      ],
      "rotation": [
        0,
        0,
        0
      ],
      "scale": [
        1,
        1,
        1
      ]
    }
  },
  "lights": {
    "on": true,
    "blue": true,
    "gold": true,
    "tube": true,
    "power": 0.4
  },
  "typing": true,
  "scrolling": true,
};
const defaults = preset.lights;
const storage = "portfolio.room.v4";
function readLayout() {
  try {
    const current=localStorage.getItem(storage);
    if(current)return JSON.parse(current);
    const prior=JSON.parse(localStorage.getItem("portfolio.room.v3") || localStorage.getItem("portfolio.room.v2") || "{}");
    return {...prior,lights:{...prior.lights,blue:true}};
  } catch {return {};}
}
function title(name) {
  return name.replace(/([a-z])([A-Z])/g,"$1 $2");
}
function Assembly({name, children, selected, mode, layout, change}) {
  const ref = useRef();
  const value = layout[name] || {};
  return <>
    <group ref={ref} position={value.position || [0,0,0]} rotation={value.rotation || [0,0,0]}
       scale={value.scale || [1,1,1]} visible={!value.hidden}>{children}</group>
    {selected === name && !value.hidden && <TransformControls object={ref} mode={mode} size={.75}
      onMouseUp={() => {
        const obj=ref.current;
        change(name,{position:obj.position.toArray(),rotation:obj.rotation.toArray().slice(0,3),scale:obj.scale.toArray()});
      }}/>}
  </>;
}

export default function Studio() {
  const {clip:preview,picker}=useIdleChoice();
  const [showConfig,setShowConfig]=useState(()=>new URLSearchParams(window.location.search).get("config")==="1");
  const [audioReady,setAudioReady]=useState(false);
  const [options,setOptions]=useState(false);
  const [boardOwner,setBoardOwner]=useState("Nitesh");
  const [storyUi,setStoryUi]=useState({phase:"room",seated:true,boardReady:false,greetingReady:false,niteshCloud:false,rakeshCloud:false});
  const storyRef=useRef({target:0,value:0,niteshWaveAt:null,rakeshWaveAt:null,autoSit:null});
  const niteshAnchorRef=useRef(null);
  const rakeshAnchorRef=useRef(null);
  const scrollThumbRef=useRef(null);
  const touchYRef=useRef(null);
  const [isMobile]=useState(()=>typeof window!=="undefined" && window.innerWidth<768);

  // Keep all config/debug panels intact but hidden by default; press Shift+D (or open ?config=1) to toggle
  useEffect(()=>{
    function onKeyDown(e){
      if(e.shiftKey && (e.key==="D" || e.key==="d") && !e.target?.closest?.("input, textarea, select")){
        e.preventDefault();
        setShowConfig(v=>!v);
      }
    }
    window.addEventListener("keydown",onKeyDown);
    return ()=>window.removeEventListener("keydown",onKeyDown);
  },[]);

  const loading=useProgress(state=>state.active);
  const {controls,play,busy,error,moves}=useMotionOptions(()=>{
    setSelected("");setPanel(false);setOptions(false);cam.show(false);
    const s=storyRef.current;
    s.autoSit=null;
    s.niteshWaveAt=null;
    s.rakeshWaveAt=null;
    s.target=0.36;
  },!loading,showConfig);
  const [saved] = useState(readLayout);
  const [layout,setLayout] = useState(saved.layout || preset.layout);
  const [lights,setLights] = useState({...defaults,...saved.lights});
  const [scrolling,setScrolling] = useState(saved.scrolling ?? preset.scrolling);
  const [typing,setTyping] = useState(saved.typing ?? preset.typing);
  const [panel,setPanel] = useState(false);
  const [selected,setSelected] = useState("");
  const [mode,setMode] = useState("translate");
  const cam=useRoomCamera();
  const value = layout[selected] || {};

  const goSayHi=useCallback(()=>{
    if(loading)return;
    setSelected("");setPanel(false);setOptions(false);cam.show(false);
    const s=storyRef.current;
    s.autoSit=null;
    if(s.value>=BOARD_IN_START)s.value=0;
    s.niteshWaveAt=null;
    s.rakeshWaveAt=null;
    s.target=0.36;
    if(!moves && !busy)play();
  },[loading,cam,moves,busy,play]);

  const backToDesks=useCallback(()=>{
    cam.show(false);
    const s=storyRef.current;
    if(s.value>0.02 && s.value<BOARD_IN_START){
      const fromT=s.value>=WALK_END?6.8:(s.value/WALK_END)*4.8;
      s.autoSit={at:performance.now(),fromT};
      s.target=0;
      return;
    }
    if(s.value>=BOARD_IN_START){
      s.autoSit=null;
      s.target=1;
      return;
    }
    s.autoSit=null;
    s.niteshWaveAt=null;
    s.rakeshWaveAt=null;
    s.target=0;
  },[cam]);

  const openNoticeBoard=useCallback((who="Nitesh")=>{
    setSelected("");setPanel(false);setOptions(false);cam.show(false);
    setBoardOwner(who);
    const s=storyRef.current;
    s.autoSit=null;
    s.target=0.68;
  },[cam]);

  const switchBoardOwner=useCallback((who)=>{
    unlockRoomAudio();
    setBoardOwner(who);
  },[]);

  // Unlock preloaded WAV audio cleanly on first click/tap/key (Brave/Chrome/Safari)
  useEffect(()=>{
    const unsub=onAudioStateChange(setAudioReady);
    const unlock=()=>unlockRoomAudio();
    window.addEventListener("pointerdown",unlock,{passive:true});
    window.addEventListener("click",unlock,{passive:true});
    window.addEventListener("touchstart",unlock,{passive:true});
    window.addEventListener("keydown",unlock,{passive:true});
    return ()=>{
      unsub();
      window.removeEventListener("pointerdown",unlock);
      window.removeEventListener("click",unlock);
      window.removeEventListener("touchstart",unlock);
      window.removeEventListener("keydown",unlock);
    };
  },[]);

  // Forward-only endless scroll loop (NO backward walking!):
  // 0.00..0.30: Walk forward | 0.30..0.46: Say Hi + clouds | 0.46..0.80: Notice Board (button switches Nitesh<->Rakesh)
  // 0.80..0.99: Zoom back out to starting room with both already seated -> wraps smoothly to 0.00 for endless loop!
  useEffect(()=>{
    function applyDelta(deltaY){
      // Never walk backwards on scroll-up; only advance forward through the endless loop
      if(deltaY<=0)return;
      const s=storyRef.current;
      s.autoSit=null;
      const step=Math.min(0.022,deltaY*0.00018);
      const maxTarget=Math.min(1,s.value+0.09);
      s.target=Math.min(maxTarget,s.target+step);
    }
    function onWheel(e){
      if(e.ctrlKey||e.metaKey)return;
      if(panel||options||cam.open||loading)return;
      if(e.target?.closest?.("aside, select, textarea, input"))return;
      e.preventDefault();
      applyDelta(e.deltaY);
    }
    function onTouchStart(e){
      if(e.touches.length===1)touchYRef.current=e.touches[0].clientY;
    }
    function onTouchMove(e){
      if(e.touches.length!==1||touchYRef.current===null)return;
      if(panel||options||cam.open||loading)return;
      if(e.target?.closest?.("aside, select, textarea, input, .miniScrollBar"))return;
      const dy=touchYRef.current-e.touches[0].clientY;
      if(Math.abs(dy)<4)return;
      touchYRef.current=e.touches[0].clientY;
      applyDelta(dy*1.35);
    }
    function onTouchEnd(){touchYRef.current=null;}
    window.addEventListener("wheel",onWheel,{passive:false});
    window.addEventListener("touchstart",onTouchStart,{passive:true});
    window.addEventListener("touchmove",onTouchMove,{passive:true});
    window.addEventListener("touchend",onTouchEnd,{passive:true});
    return ()=>{
      window.removeEventListener("wheel",onWheel);
      window.removeEventListener("touchstart",onTouchStart);
      window.removeEventListener("touchmove",onTouchMove);
      window.removeEventListener("touchend",onTouchEnd);
    };
  },[panel,options,cam.open,loading]);

  const handleMiniBarJump=useCallback((e)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    const ratio=Math.max(0,Math.min(0.98,(e.clientY-rect.top)/Math.max(1,rect.height)));
    const s=storyRef.current;
    s.autoSit=null;
    // Never reverse-walk if jumping earlier during walk; jump forward or reset cleanly to start
    if(ratio<s.value && s.value<BOARD_IN_START){
      s.value=0;
      s.niteshWaveAt=null;
      s.rakeshWaveAt=null;
      s.target=0;
      return;
    }
    s.target=ratio;
  },[]);

  const change=useCallback((name, patch)=>{
    setLayout(old => ({...old, [name]:{...old[name],...patch}}));
  },[]);
  const select=useCallback((name)=>{
    if(!showConfig||!storyUi.seated||options||cam.open||storyUi.boardReady)return;
    setSelected(name);
    setPanel(true);
  },[showConfig,storyUi.seated,options,cam.open,storyUi.boardReady]);

  const json = JSON.stringify({layout,lights,typing,scrolling,camera:cam.settings});
  useEffect(() => {
    try { localStorage.setItem(storage,json); } catch { /* Private browsing */ }
  },[json]);
  function toggle(key) {
    setLights(old => ({...old,[key]:!old[key]}));
  }

  const inBoard=storyUi.boardReady;
  const activePortfolio=portfolios[boardOwner] || portfolios.Nitesh;
  const isStanding=storyUi.phase==="greeting";
  const inBoardCam=storyUi.phase==="toBoard" || storyUi.phase==="board" || storyUi.phase==="leavingBoard";
  const cameraLocked=inBoardCam || storyUi.phase==="walking" || storyUi.phase==="returning";
  const atStartOrDone=storyUi.phase==="room" || storyUi.phase==="done";

  return <main className="roomStudio">
    <Canvas orthographic shadows dpr={isMobile ? [1,1.25] : [1,1.5]} frameloop="always"
      gl={{antialias:true,powerPreference:"high-performance"}}
      camera={{position:[-5.8,4.8,7.5], near:.05,far:100}} onPointerMissed={()=>setSelected("")}>
      <RoomCamera settings={cam.settings} update={cam.update} locked={cameraLocked}
        enableZoom={cam.open||panel} parallaxEnabled={!panel&&!options&&!cam.open}
        storyRef={storyRef} onStoryStateChange={setStoryUi}
        niteshAnchorRef={niteshAnchorRef} rakeshAnchorRef={rakeshAnchorRef}
        scrollThumbRef={scrollThumbRef}/>
      <hemisphereLight intensity={.19} color="#fff5ed" groundColor="#b9a6b4"/>
      <directionalLight position={[-3,6,4]} intensity={.08}
        castShadow shadow-mapSize={isMobile ? [512,512] : [1024,1024]} shadow-normalBias={.009} shadow-bias={-.00035}/>
      {/* Short-range portrait face fill lights: illuminate faces clearly at front standing spots without affecting walls or desks */}
      <pointLight position={[-.46,1.46,1.46]} color="#fff5eb" intensity={lights.on ? 1.85 : 0.75} distance={1.15} decay={2}/>
      <pointLight position={[.24,1.48,1.46]} color="#fff5eb" intensity={lights.on ? 1.85 : 0.75} distance={1.15} decay={2}/>
      <Suspense fallback={null}>
        {Object.entries(sets).map(([name,parts]) =>
          <Assembly key={name} {...{name,layout,selected,mode,change}}>
            {parts.map(id => {
              const Part=Models[id];
              return <Part key={id} active={selected===id} data={layout[id] || {}}
                {...{select,change,mode,lights,typing,scrolling,storyRef,moves,preview,boardOwner,inBoard}}
                seated={storyUi.seated}
                onOpenBoard={!panel&&!options&&!cam.open?()=>openNoticeBoard(boardOwner):undefined}
                onSwitchOwner={switchBoardOwner}/>;
            })}
          </Assembly>)}
      </Suspense>
    </Canvas>
    <RoomLoader/>
    <GreetingClouds showNitesh={!!storyUi.niteshCloud} showRakesh={!!storyUi.rakeshCloud} niteshAnchorRef={niteshAnchorRef} rakeshAnchorRef={rakeshAnchorRef}/>

    {/* Compact middle-right scroll progress indicator (zero re-render DOM ref) */}
    {!panel && !options && !cam.open && !loading && (
      <div
        className="miniScrollBar"
        role="slider"
        aria-label="Scroll progress"
        aria-valuemin={0}
        aria-valuemax={100}
        onClick={handleMiniBarJump}
        title="Scroll position"
      >
        <div className="miniScrollTrack">
          <span className="miniScrollThumb" ref={scrollThumbRef}/>
        </div>
      </div>
    )}

    {/* Clean portfolio switch button right below the Notice Board (only visible when zoomed on board) */}
    {inBoard && !showConfig && (
      <nav className="boardSwitchDock" aria-label="Switch notice board portfolio">
        <button
          type="button"
          className={`boardSwitch ${activePortfolio.switchTo==="Rakesh"?"toRakesh":"toNitesh"}`}
          onClick={()=>switchBoardOwner(activePortfolio.switchTo)}
        >
          {activePortfolio.switchTo==="Rakesh"?"View Rakesh’s Portfolio →":"← Back to Nitesh’s Portfolio"}
        </button>
      </nav>
    )}

    {!audioReady && !loading && (
      <button
        type="button"
        className="soundUnlockPill"
        onClick={()=>{
          unlockRoomAudio().then(ok=>{
            if(ok)playBubblePop("nitesh");
          });
        }}
      >
        🔊 Tap for sound
      </button>
    )}

    {showConfig && <>
      <header>
        <a href="/">← Portfolio</a>
        <div>
          {storyUi.greetingReady && !inBoard && picker}
          {atStartOrDone && <button className="sayHi" disabled={loading} onClick={goSayHi}>Say Hi</button>}
          {!inBoard && <button onClick={()=>openNoticeBoard("Nitesh")}>Notice Board</button>}
          {inBoard && <button onClick={backToDesks}>Back to Room &amp; Desks →</button>}
          {atStartOrDone && <button aria-expanded={options} onClick={()=>{setPanel(false);setSelected("");cam.show(false);setOptions(!options)}}>Motions</button>}
          {(atStartOrDone||storyUi.greetingReady)&&!inBoard&&<button aria-expanded={cam.open} onClick={()=>{setOptions(false);setPanel(false);setSelected("");cam.show(!cam.open)}}>Camera</button>}
          <button aria-pressed={lights.on} onClick={()=>toggle("on")}>☀ Lights {lights.on ? "on" : "off"}</button>
          {atStartOrDone && <><button onClick={()=>cam.reset()}>Reset view</button>
          <button aria-expanded={panel} onClick={()=>{cam.show(false);setOptions(false);setPanel(!panel)}}>{panel ? "Close" : "Customize"}</button></>}
        </div>
      </header>

      {!panel && !options && !cam.open && (
        <nav className="stageRail" aria-label="Scroll tour stages">
          <button type="button" className={storyUi.phase==="room"?"active":""} onClick={()=>{const s=storyRef.current;s.autoSit=null;if(s.value>=0.96){s.value=0;s.waved=false;s.waveAt=null;}s.target=0;}}>
            <span className="dot"/><span>Room</span>
          </button>
          <button type="button" className={storyUi.phase==="walking"||storyUi.phase==="greeting"?"active":""} onClick={goSayHi}>
            <span className="dot"/><span>Say Hi</span>
          </button>
          <button type="button" className={storyUi.phase==="toBoard"||storyUi.phase==="board"?"active":""} onClick={()=>openNoticeBoard("Nitesh")}>
            <span className="dot"/><span>Notice Board</span>
          </button>
          <button type="button" className={storyUi.phase==="leavingBoard"||storyUi.phase==="returning"||storyUi.phase==="done"?"active":""} onClick={backToDesks}>
            <span className="dot"/><span>Back to Desks</span>
          </button>
        </nav>
      )}

      {cam.panel}
      {options && controls}
      {!options && error && <p className="loadingRoom" role="alert">{error}</p>}
      {panel && <aside>
        <h2>Customize room</h2>
        <select aria-label="Object" value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Select an object</option>
          {Object.entries(sets).map(([name,parts])=><optgroup key={name} label={name}>
            <option value={name}>Entire {name}</option>
            {parts.map(id=><option key={id} value={id}>{title(id)}</option>)}
          </optgroup>)}
        </select>
        {selected && <>
          <div className="modes">{["translate","rotate","scale"].map(key=>
            <button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{key==="translate"?"Move":key}</button>)}</div>
          {!sets[selected] && <label>Color tint<input type="color" value={value.tint||"#ffffff"} onChange={e=>change(selected,{tint:e.target.value})}/></label>}
          <label>Visible<input type="checkbox" checked={!value.hidden} onChange={()=>change(selected,{hidden:!value.hidden})}/></label>
          <button onClick={()=>setLayout(old=>({...old,[selected]:preset.layout[selected] || {}}))}>Reset selection</button>
        </>}
        <h3>Lighting</h3>
        {Object.entries({tube:"Tube light",gold:"Warm LED",blue:"Blue LED"}).map(([key,label])=>
          <label key={key}>{label}<input type="checkbox" checked={lights[key]} onChange={()=>toggle(key)}/></label>)}
        <label>Intensity<input type="range" min=".1" max="2" step=".05" value={lights.power} onChange={e=>setLights({...lights,power:+e.target.value})}/></label>
        <label>Tablet scrolling<input type="checkbox" checked={scrolling} onChange={()=>setScrolling(!scrolling)}/></label>
        <label>Typing animation<input type="checkbox" checked={typing} onChange={()=>setTyping(!typing)}/></label>
        <div className="modes">
          <a download="room-layout.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(json)}>Export JSON</a>
          <button onClick={()=>{setLayout(preset.layout);setLights(defaults);setTyping(preset.typing);setScrolling(preset.scrolling);setSelected("");cam.reset()}}>Reset all</button>
        </div>
      </aside>}

      {isStanding && storyUi.greetingReady && (
        <nav className="brothers" aria-label="Meet the brothers">
          <button onClick={()=>openNoticeBoard("Nitesh")}>Nitesh’s Notice Board</button>
          <button onClick={()=>openNoticeBoard("Rakesh")}>Rakesh’s Notice Board</button>
          <button onClick={backToDesks}>Back to desks</button>
        </nav>
      )}

      {inBoard && (
        <nav className="boardActions" aria-label="Notice board controls">
          {activePortfolio.links?.resume && (
            <a href={activePortfolio.links.resume} target="_blank" rel="noreferrer">Resume ↗</a>
          )}
          {activePortfolio.links?.github && (
            <a href={activePortfolio.links.github} target="_blank" rel="noreferrer">GitHub ↗</a>
          )}
          <button
            type="button"
            className={`boardSwitch ${activePortfolio.switchTo==="Rakesh"?"toRakesh":"toNitesh"}`}
            onClick={()=>switchBoardOwner(activePortfolio.switchTo)}
          >
            {activePortfolio.switchTo==="Rakesh"?"View Rakesh’s Portfolio →":"← Back to Nitesh’s Portfolio"}
          </button>
          <button type="button" className="boardBack" onClick={backToDesks}>Return to Room &amp; Sit ↓</button>
        </nav>
      )}

      {!panel && !options && !cam.open && !inBoard && (
        <footer className={isStanding && storyUi.greetingReady ? "scrollHint lifted" : "scrollHint"}>
          {storyUi.phase==="room" && "Scroll down to walk forward & Say Hi ↓ · Move mouse to look around"}
          {storyUi.phase==="walking" && "Keep scrolling to bring Nitesh & Rakesh forward ↓"}
          {storyUi.phase==="greeting" && !storyUi.greetingReady && "Saying Hi…"}
          {storyUi.phase==="greeting" && storyUi.greetingReady && "Keep scrolling down for Notice Board ↓"}
          {storyUi.phase==="toBoard" && "Moving smoothly to Notice Board…"}
          {storyUi.phase==="leavingBoard" && "Returning camera to room view…"}
          {storyUi.phase==="returning" && "Nitesh & Rakesh heading back to desks together…"}
          {storyUi.phase==="done" && "Back at their desks · Scroll up anytime to replay ↑"}
        </footer>
      )}
    </>}
  </main>;
}
