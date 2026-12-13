import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {OrbitControls} from "@react-three/drei";
import {MathUtils,Vector3} from "three";
import preset from "./camera.json";
import {BOARD_CENTER} from "./NoticeBoard";
import {WALK_END,NITESH_ARRIVE,BOARD_IN_START,BOARD_IN_END,BOARD_OUT_START,BOARD_OUT_END,LOOP_END,returnDuration} from "./Greeting";

const {clamp,degToRad:rad,radToDeg:deg,lerp}=MathUtils;
const roomTarget=new Vector3(-.21,1.23,-.11);
const boardTargetVec=new Vector3(...BOARD_CENTER);
const tmpTarget=new Vector3();
const niteshHeadVec=new Vector3(.38,1.66,.94);
const rakeshHeadVec=new Vector3(-.58,1.62,.94);
const tmpProj=new Vector3();
const axes={zoom:["Zoom",.2,6,.01],x:["X · Tilt",0,89,.1],y:["Y · Orbit",-179,179,.1],z:["Z · Roll",-90,90,.1]};
const key="room.camera.v3";
function defaults(){
  try{
    const stored=JSON.parse(localStorage.getItem(key));
    if(Object.keys(axes).every(id=>{
      const {min,value,max}=stored[id];
      return [min,value,max].every(Number.isFinite)&&axes[id][1]<=min&&min<=value&&value<=max&&max<=axes[id][2];
    }))return stored;
  }catch{/* No saved view */}
  return preset;
}
export function useRoomCamera(){
  const [settings,set]=useState(defaults);
  const [open,show]=useState(false);
  const [message,notify]=useState("");
  const [fallback,display]=useState(false);
  function update(next){set(next);notify("");display(false)}
  function edit(id,field,number){
    const [,low,high]=axes[id];
    const range={...settings[id],[field]:clamp(number,low,high)};
    if(field==="min")range.min=Math.min(range.min,range.max);
    if(field==="max")range.max=Math.max(range.min,range.max);
    range.value=clamp(range.value,range.min,range.max);
    update({...settings,[id]:range});
  }
  const json=JSON.stringify(settings,null,2);
  function save(){
    try{localStorage.setItem(key,json);notify("Default saved in this browser.")}
    catch{notify("Storage unavailable. Copy JSON to keep your view.")}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(json);notify("Camera JSON copied.")}
    catch{display(true);notify("Select and copy the JSON below.")}
  }
  const panel=open&&<aside className="cameraPanel">
    <button className="cameraClose" aria-label="Close camera" onClick={()=>show(false)}>×</button>
    <h2>Camera limits</h2>
    <div className="camRow"><span>Min</span><span>Current</span><span>Max</span></div>
    {Object.entries(axes).map(([id,[label,low,high,step]])=>{
      const range=settings[id];
      return <div className="camAxis" key={id}>
        <strong>{label} {id==="zoom"?"×":"°"}</strong>
        <div className="camRow">{["min","value","max"].map(field=>
          <input key={field+range[field]} aria-label={id+" "+field} type="number"
            min={low} max={high} step={step} defaultValue={range[field]}
            onKeyDown={e=>{if(e.key==="Enter")e.target.blur()}}
            onBlur={e=>{
              const n=e.target.valueAsNumber;
              e.target.value=range[field];
              if(Number.isFinite(n))edit(id,field,n);
            }}/>)}</div>
        <input aria-label={label} type="range" min={range.min} max={range.max} step={step}
          value={range.value} disabled={range.min===range.max} onChange={e=>edit(id,"value",+e.target.value)}/>
      </div>
    })}
    <div className="modes"><button onClick={copy}>Copy JSON</button><button className="sayHi" onClick={save}>Save default</button></div>
    <p role="status">{message}</p>
    {fallback&&<textarea readOnly value={json} onFocus={e=>e.target.select()}/>}
    <button onClick={()=>update(preset)}>Reference view</button>
  </aside>;
  return {settings,update,open,show,panel,reset:()=>update({...defaults()})};
}

export function RoomCamera({settings,update,locked,enableZoom=false,parallaxEnabled=true,storyRef,onStoryStateChange,niteshAnchorRef,rakeshAnchorRef,scrollThumbRef}){
  const {camera,size,invalidate}=useThree();
  const orbit=useRef();
  const prevBoardCam=useRef(0);
  const lastUiKey=useRef("");
  const dragging=useRef(false);
  const settling=useRef(false);
  const lastOrbitAngles=useRef({x:settings.x.value,y:settings.y.value});
  const smoothAngles=useRef({x:settings.x.value,y:settings.y.value});
  const pointerTarget=useRef({x:0,y:0});
  const pointerSmooth=useRef({x:0,y:0});
  const isTouchDevice=useRef(typeof window!=="undefined" && window.matchMedia?.("(pointer: coarse)")?.matches);
  const {zoom,x,y,z}=settings;
  const isPortrait=size.width<size.height;
  const isMobile=size.width<700;
  // On mobile portrait screens, zoom slightly closer so the room fills the viewport cleanly
  const mobileZoomBoost=isPortrait ? 1.34 : isMobile ? 1.12 : 1;
  const unit=Math.min(size.width/5.62,size.height/3.94)*mobileZoomBoost;

  useEffect(()=>{
    if(isTouchDevice.current)return;
    function onPointerMove(e){
      const nx=(e.clientX/Math.max(1,window.innerWidth))*2-1;
      const ny=(e.clientY/Math.max(1,window.innerHeight))*2-1;
      pointerTarget.current.x=clamp(nx,-1,1);
      pointerTarget.current.y=clamp(ny,-1,1);
    }
    function onPointerLeave(){
      pointerTarget.current.x=0;
      pointerTarget.current.y=0;
    }
    window.addEventListener("pointermove",onPointerMove,{passive:true});
    window.addEventListener("pointerleave",onPointerLeave,{passive:true});
    return ()=>{
      window.removeEventListener("pointermove",onPointerMove);
      window.removeEventListener("pointerleave",onPointerLeave);
    };
  },[]);

  useLayoutEffect(()=>{
    if(prevBoardCam.current>0.001 || dragging.current || settling.current)return;
    const ctrl=orbit.current;
    const target=ctrl.target.copy(roomTarget);
    smoothAngles.current.x=x.value;
    smoothAngles.current.y=y.value;
    camera.position.setFromSphericalCoords(10,rad(90-x.value),rad(y.value)).add(target);
    camera.zoom=zoom.value*unit;
    camera.updateProjectionMatrix();
    ctrl.update();
    invalidate();
  },[settings,unit,camera,invalidate]);
  function onDragStart(){
    dragging.current=true;
    settling.current=true;
    const ctrl=orbit.current;
    if(ctrl){
      lastOrbitAngles.current.x=90-deg(ctrl.getPolarAngle());
      lastOrbitAngles.current.y=deg(ctrl.getAzimuthalAngle());
    }
  }
  function onDragEnd(){
    dragging.current=false;
    // Keep settling=true so OrbitControls damping glides smoothly to a gentle stop
    settling.current=true;
  }
  function commitOrbitAngles(){
    if(prevBoardCam.current>0.001)return;
    const ctrl=orbit.current;
    const curX=clamp(+(90-deg(ctrl.getPolarAngle())).toFixed(2),x.min,x.max);
    const curY=clamp(+deg(ctrl.getAzimuthalAngle()).toFixed(2),y.min,y.max);
    const curZ=clamp(+(camera.zoom/unit).toFixed(3),zoom.min,zoom.max);
    smoothAngles.current.x=curX;
    smoothAngles.current.y=curY;
    const next={
      ...settings,
      x:{...x,value:curX},
      y:{...y,value:curY},
      zoom:{...zoom,value:curZ},
    };
    update(next);
  }
  useFrame((_,delta)=>{
    const dt=Math.min(delta,0.05);
    const story=storyRef?.current;
    const now=performance.now();

    // Smooth mouse-move parallax damping
    const pGoalX=parallaxEnabled && !dragging.current ? pointerTarget.current.x : 0;
    const pGoalY=parallaxEnabled && !dragging.current ? pointerTarget.current.y : 0;
    const pAlpha=1-Math.exp(-4.2*dt);
    pointerSmooth.current.x+=(pGoalX-pointerSmooth.current.x)*pAlpha;
    pointerSmooth.current.y+=(pGoalY-pointerSmooth.current.y)*pAlpha;

    if(story){
      if(story.autoSit){
        const elapsed=(now-story.autoSit.at)/1000;
        const dur=returnDuration(story.autoSit.fromT);
        if(elapsed>=dur){
          story.autoSit=null;
          story.value=0;
          story.target=0;
          story.niteshWaveAt=null;
          story.rakeshWaveAt=null;
        }
        invalidate();
      }else{
        const diff=story.target-story.value;
        if(Math.abs(diff)>0.0004){
          const inBoardGlide=(story.value>=BOARD_IN_START && story.value<=BOARD_OUT_END) || (story.target>=BOARD_IN_START && story.target<=BOARD_OUT_END);
          const speed=inBoardGlide ? 2.1 : 2.8;
          const maxRate=inBoardGlide ? 0.125 : 0.115;
          const rawStep=diff*(1-Math.exp(-speed*dt));
          const maxStep=maxRate*dt;
          story.value+=Math.max(-maxStep,Math.min(maxStep,rawStep));
          invalidate();
        }else if(story.value!==story.target){
          story.value=story.target;
          invalidate();
        }
        // Seamless endless loop: once zoomed back out to the starting room view, wrap cleanly to 0
        if(story.value>=LOOP_END){
          story.value=0;
          story.target=0;
          story.niteshWaveAt=null;
          story.rakeshWaveAt=null;
          invalidate();
        }
      }
      const S=story.value;
      if(!story.autoSit){
        // Trigger Nitesh's wave the instant Nitesh reaches the front (~0.19)
        if(S>=NITESH_ARRIVE-0.004 && S<BOARD_IN_END){
          if(!story.niteshWaveAt)story.niteshWaveAt=now;
        }else{
          story.niteshWaveAt=null;
        }
        // Trigger Rakesh's wave the instant Rakesh reaches the front (~0.30)
        if(S>=WALK_END-0.006 && S<BOARD_IN_END){
          if(!story.rakeshWaveAt)story.rakeshWaveAt=now;
        }else{
          story.rakeshWaveAt=null;
        }
      }

      // Update middle-right mini scrollbar directly via DOM ref (ZERO React re-renders while scrolling!)
      if(scrollThumbRef?.current){
        scrollThumbRef.current.style.transform=`translateY(${(S*72).toFixed(1)}px)`;
      }

      // Camera glides smoothly UP to Notice Board (0.46 -> 0.60), holds cleanly on board (0.60 -> 0.80),
      // then glides smoothly BACK to starting room view (0.80 -> 0.98) with both already seated!
      const camIn=clamp((S-BOARD_IN_START)/(BOARD_IN_END-BOARD_IN_START),0,1);
      const camOut=clamp((S-BOARD_OUT_START)/(BOARD_OUT_END-BOARD_OUT_START),0,1);
      const boardCamP=story.autoSit ? 0 : camIn*(1-camOut);

      const seated=!story.autoSit && (S<=0.002 || S>=BOARD_IN_END);
      const boardReady=boardCamP>=0.88;
      const niteshCloud=!story.autoSit && S>=NITESH_ARRIVE-0.004 && S<BOARD_IN_START;
      const rakeshCloud=!story.autoSit && S>=WALK_END-0.006 && S<BOARD_IN_START;
      const waveElapsed=story.rakeshWaveAt?(now-story.rakeshWaveAt)/1000:0;
      const greetingReady=rakeshCloud && waveElapsed>=1.95;

      let phase="room";
      if(story.autoSit)phase="returning";
      else if(S>=BOARD_OUT_END)phase="room";
      else if(S>=BOARD_OUT_START)phase="leavingBoard";
      else if(boardReady)phase="board";
      else if(S>=BOARD_IN_START)phase="toBoard";
      else if(S>=WALK_END-0.006)phase="greeting";
      else if(S>0.002)phase="walking";

      // Only notify React when discrete phase/flags change — prevents re-rendering 50 3D objects during scroll!
      const uiKey=`${phase}|${seated}|${boardReady}|${greetingReady}|${niteshCloud}|${rakeshCloud}`;
      if(onStoryStateChange && uiKey!==lastUiKey.current){
        lastUiKey.current=uiKey;
        onStoryStateChange({phase,seated,boardReady,greetingReady,niteshCloud,rakeshCloud});
      }

      const ctrl=orbit.current;
      const prev=prevBoardCam.current;
      prevBoardCam.current=boardCamP;

      // Bounded interactive mouse parallax angles (disabled on touch devices & fades out when zoomed on board)
      const pWeight=isTouchDevice.current ? 0 : (1-boardCamP);
      const baseX=clamp(x.value-pointerSmooth.current.y*3.2*pWeight,x.min,x.max);
      const baseY=clamp(y.value+pointerSmooth.current.x*4.8*pWeight,y.min,y.max);

      if(boardCamP>0.0005){
        dragging.current=false;
        settling.current=false;
        const e=boardCamP*boardCamP*(3-2*boardCamP);
        tmpTarget.lerpVectors(roomTarget,boardTargetVec,e);
        ctrl.target.copy(tmpTarget);
        const curX=lerp(smoothAngles.current.x,0,e);
        const curY=lerp(smoothAngles.current.y,0,e);
        const curZ=lerp(z.value,0,e);
        const roomZoom=zoom.value*unit;
        const padX=isMobile ? 16 : 48;
        const padY=isMobile ? 120 : 128;
        const availW=Math.max(280,size.width-padX);
        const availH=Math.max(220,size.height-padY);
        const boardZoom=Math.min(availW/(isMobile?1.30:1.34),availH/0.9);
        camera.zoom=Math.exp(lerp(Math.log(roomZoom),Math.log(boardZoom),e));
        camera.position.setFromSphericalCoords(10,rad(90-curX),rad(curY)).add(tmpTarget);
        camera.lookAt(tmpTarget);
        if(Math.abs(curZ)>0.001)camera.rotateZ(rad(curZ));
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        return;
      }
      if(prev>0.0005){
        ctrl.target.copy(roomTarget);
        camera.zoom=zoom.value*unit;
        camera.updateProjectionMatrix();
      }
      if(dragging.current || settling.current){
        // Smooth damped OrbitControls motion while dragging & gently coasting to rest after release
        ctrl.update();
        const ox=90-deg(ctrl.getPolarAngle());
        const oy=deg(ctrl.getAzimuthalAngle());
        smoothAngles.current.x=ox;
        smoothAngles.current.y=oy;
        const moved=Math.abs(ox-lastOrbitAngles.current.x)+Math.abs(oy-lastOrbitAngles.current.y);
        lastOrbitAngles.current.x=ox;
        lastOrbitAngles.current.y=oy;
        if(!dragging.current && moved<0.005){
          settling.current=false;
          commitOrbitAngles();
        }
      }else{
        // Silky exponential interpolation for mouse parallax & idle camera transitions
        const follow=1-Math.exp(-5.0*dt);
        smoothAngles.current.x+=(baseX-smoothAngles.current.x)*follow;
        smoothAngles.current.y+=(baseY-smoothAngles.current.y)*follow;
        ctrl.target.copy(roomTarget);
        camera.position.setFromSphericalCoords(10,rad(90-smoothAngles.current.x),rad(smoothAngles.current.y)).add(roomTarget);
      }

      const lookCtrl=orbit.current;
      camera.lookAt(lookCtrl.target);
      camera.rotateZ(rad(z.value));
      camera.updateMatrixWorld();

      // Project cloud bubble anchors whenever either brother's cloud is visible
      if((niteshCloud || rakeshCloud) && niteshAnchorRef?.current && rakeshAnchorRef?.current){
        tmpProj.copy(niteshHeadVec).project(camera);
        let nx=(tmpProj.x*0.5+0.5)*size.width;
        let ny=(-tmpProj.y*0.5+0.5)*size.height;
        tmpProj.copy(rakeshHeadVec).project(camera);
        let rx=(tmpProj.x*0.5+0.5)*size.width;
        let ry=(-tmpProj.y*0.5+0.5)*size.height;
        if(size.width<680){
          // Keep mobile cloud bubbles cleanly separated horizontally & vertically so they NEVER overlap
          rx=Math.min(rx,size.width*0.29);
          nx=Math.max(nx,size.width*0.71);
          ry-=42;
          ny+=4;
        }
        rakeshAnchorRef.current.style.transform=`translate3d(${Math.round(rx)}px,${Math.round(ry)}px,0) translate(-50%,-100%)`;
        niteshAnchorRef.current.style.transform=`translate3d(${Math.round(nx)}px,${Math.round(ny)}px,0) translate(-50%,-100%)`;
      }
      return;
    }
    const ctrl=orbit.current;
    camera.lookAt(ctrl.target);
    camera.rotateZ(rad(z.value));
    camera.updateMatrixWorld();
  },-.5);
  return <OrbitControls ref={orbit} enabled={!locked} makeDefault enablePan={false} enableZoom={enableZoom}
    enableDamping={true} dampingFactor={0.06} rotateSpeed={0.38}
    minZoom={unit*zoom.min} maxZoom={unit*zoom.max}
    minPolarAngle={rad(90-x.max)} maxPolarAngle={rad(90-x.min)}
    minAzimuthAngle={rad(y.min)} maxAzimuthAngle={rad(y.max)} onStart={onDragStart} onEnd={onDragEnd}/>;
}
