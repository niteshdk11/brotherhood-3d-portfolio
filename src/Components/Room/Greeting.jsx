import {previewMotion} from "./IdlePicker";
import {useLayoutEffect,useRef,useState,useEffect} from "react";
import {useFrame} from "@react-three/fiber";
import {Vector3,Quaternion,Matrix4} from "three";

const V=(...args)=>new Vector3(...args);
const up=V(0,1,0);
function ramp(t,a,b){
  const f=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return f*f*(3-2*f);
}

export const WALK_END = 0.30;
export const NITESH_ARRIVE = (3.03 / 4.8) * WALK_END; // ~0.1894: exact moment Nitesh reaches the front
export const BOARD_IN_START = 0.46;
export const BOARD_IN_END = 0.60;
export const BOARD_OUT_START = 0.80;
export const BOARD_OUT_END = 0.98;
export const LOOP_END = 0.992;

export function returnDuration(fromT = 6.8){
  const startNitesh=Math.min(3.05,Math.max(0,fromT));
  const startRakesh=Math.min(3.05,Math.max(0,fromT-1.75));
  const sitRakesh=startRakesh/1.35;
  const tabletStart=Math.max(0,sitRakesh-.45);
  const tabletEnd=tabletStart+Math.min(2.16,Math.max(0,fromT))/2.2;
  return Math.max(startNitesh/1.35,tabletEnd)+.16;
}

function emptyMoves(){
  return {
    Nitesh:{idle:null,turn:null,strut:null,wave:null,waveSpeed:.8},
    Rakesh:{idle:null,turn:null,strut:null,wave:null,waveSpeed:1},
  };
}

function scrollActorState(story,isBrother,now){
  const S=story.value;
  // Simultaneous button-triggered Back to Desks
  if(story.autoSit){
    const elapsed=(now-story.autoSit.at)/1000;
    const fromT=story.autoSit.fromT??6.8;
    const startU=Math.min(3.05,Math.max(0,fromT-(isBrother?1.75:0)));
    const u=Math.max(0,startU-elapsed*1.35);
    const sitRakesh=Math.min(3.05,Math.max(0,fromT-1.75))/1.35;
    const tabletStart=Math.max(0,sitRakesh-.45);
    const tabletT=Math.max(0,Math.min(2.16,Math.max(0,fromT))-Math.max(0,elapsed-tabletStart)*2.2);
    return {active:true,returning:true,t:u+(isBrother?1.75:0),u,tabletT,waving:false,holding:false,waveTime:0};
  }
  // Seated at start, and silently reset back to seated once camera is fully zoomed on Notice Board (off-screen)
  if(S<=0.002 || S>=BOARD_IN_END){
    return {active:false};
  }
  const arriveS=isBrother?WALK_END:NITESH_ARRIVE;
  // 1) Forward scroll-scrubbed walk until THIS character reaches the front
  if(S<arriveS){
    const t=(S/WALK_END)*4.8;
    return {active:true,returning:false,t,u:t-(isBrother?1.75:0),tabletT:t,waving:false,holding:false,waveTime:t};
  }
  // 2) This character arrived -> immediately wave Hello once, then stay in Neutral Idle
  const waveStart=isBrother?story.rakeshWaveAt:story.niteshWaveAt;
  const waveElapsed=waveStart?(now-waveStart)/1000:0;
  const waving=waveElapsed<2.05;
  const t=4.8+waveElapsed;
  return {active:true,returning:false,t,u:3.05,tabletT:4.8,waving,holding:!waving,waveTime:t};
}

export function useGreeting(){
  const [start,setStart]=useState(null);
  const [ready,setReady]=useState(false);
  const [profile,setProfile]=useState("");
  useEffect(()=>{
    if(!start)return;
    const ms=start.back?Math.round(returnDuration(start.fromT)*1000):6850;
    const id=setTimeout(()=>start.back?setStart(null):setReady(true),ms);
    return ()=>clearTimeout(id);
  },[start]);
  function greet(moves){setReady(false);setProfile("");setStart({at:performance.now(),moves})}
  function sit(){
    setReady(false);
    setProfile("");
    setStart(old=>{
      if(!old||old.back)return old;
      return {...old,back:performance.now(),fromT:(performance.now()-old.at)/1000};
    });
  }
  return {start,greet,ready,sit,profile,setProfile};
}

export function timeline(start){
  return start.back?Math.max(0,5.3-(performance.now()-start.back)*.00145):(performance.now()-start.at)/1000;
}

function actorTimes(start,small){
  if(!start.back){
    const t=(performance.now()-start.at)/1000;
    return {t,u:t-(small?1.75:0),tabletT:t};
  }
  const elapsed=(performance.now()-start.back)/1000;
  const fromT=start.fromT??6.8;
  const startU=Math.min(3.05,Math.max(0,fromT-(small?1.75:0)));
  const u=Math.max(0,startU-elapsed*1.35);
  const sitRakesh=Math.min(3.05,Math.max(0,fromT-1.75))/1.35;
  const tabletStart=Math.max(0,sitRakesh-.45);
  const tabletT=Math.max(0,Math.min(2.16,Math.max(0,fromT))-Math.max(0,elapsed-tabletStart)*2.2);
  return {t:u+(small?1.75:0),u,tabletT};
}

// Sample motion relative to the first FBX frame to preserve the hand and foot poses.
function idleMotion(scene,clip,small){
  const tracks=[];
  for(const track of clip.tracks){
    const [name,type]=track.name.split(".");
    if(type!=="quaternion"||! /^(Spine[12]?|Head|Neck|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm|LeftHand|RightHand)$/.test(name))continue;
    const bone=scene.getObjectByName(name);
    if(!bone)continue;
    tracks.push({bone,rest:new Quaternion(),sample:track.createInterpolant(),
      inverse:new Quaternion().fromArray(track.values).invert(),delta:new Quaternion()});
  }
  const hips=scene.getObjectByName("Hips");
  const sway=clip.tracks.find(t=>t.name==="Hips.position").createInterpolant();
  const base=V().fromArray(sway.evaluate(0));
  const shift=V(),hipsBase=V();
  return {
    capture(){
      hipsBase.copy(hips.position);
      for(const t of tracks)t.rest.copy(t.bone.quaternion);
    },
    apply(elapsed,strength){
      const sec=(elapsed*(small ? .93:1.04)+(small?3.7:0))%clip.duration;
      shift.fromArray(sway.evaluate(sec)).sub(base);
      hips.position.copy(hipsBase).addScaledVector(shift,strength*.75);
      for(const t of tracks){
        t.delta.fromArray(t.sample.evaluate(sec)).premultiply(t.inverse);
        t.bone.quaternion.copy(t.rest).slerp(t.delta.premultiply(t.rest),strength*1.45);
      }
    }
  };
}

// Solve a two-link chain with a stable bend direction, in avatar space.
function rig(scene,small,clip,walk){
  // Return to the original idle hand shape when releasing the desk or tablet.
  const relaxedFingers=new Map();
  const relaxedArms={Left:[],Right:[]};
  for(const track of clip.tracks){
    const [name,type]=track.name.split(".");
    if(type==="quaternion"&&/Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(name)){
      relaxedFingers.set(name,new Quaternion().fromArray(track.values).normalize());
      continue;
    }
    const match=name.match(/^(Left|Right)(Shoulder|Arm|ForeArm|Hand)$/);
    if(!match||type!=="quaternion")continue;
    const bone=scene.getObjectByName(name);
    if(!bone)continue;
    const q=new Quaternion().fromArray(track.values).normalize();
    // Give the oversized sleeves clearance from the hips.
    if(match[2]==="Arm"){
      q.multiply(new Quaternion().setFromAxisAngle(V(1,0,0),match[1]==="Left"?-.17:-.115));
      q.multiply(new Quaternion().setFromAxisAngle(V(0,0,1),match[1]==="Left"?.045:-.045));
    }
    relaxedArms[match[1]].push({bone,q});
  }
  const face=scene.getObjectByName("Wolf3D_Head");
  const mouth=[];
  if(face){
    const pos=face.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)+.28;
      const falloff=((y-1.047)/.014)**2+((Math.abs(z)-.022)/.014)**2;
      if(x>.667&&falloff<6)mouth.push({i,y,dy:.0048*Math.exp(-falloff)});
    }
  }
  function smile(amount){
    const pos=face?.geometry.attributes.position;
    if(!pos)return;
    for(const {i,y,dy} of mouth)pos.setY(i,y+amount*dy);
    pos.needsUpdate=true;
  }
  scene.updateWorldMatrix(true,true);
  const bones={};
  scene.traverse(b=>{if(b.isBone)bones[b.name]=b});
  const frame=scene.matrixWorld.clone().invert();
  const point=b=>b.getWorldPosition(V()).applyMatrix4(frame);
  const rotation=b=>new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(new Matrix4().multiplyMatrices(frame,b.matrixWorld)));
  const rest=Object.fromEntries(Object.entries(bones).map(([k,b])=>[k,{p:point(b),q:rotation(b),local:b.quaternion.clone()}]));
  // Walking.fbx is an in-place cycle. Drive the path here and sample only
  // the rig's body tracks so the hand poses and tablet grip are preserved.
  const gait=[];
  for(const track of walk.tracks){
    const [name,property]=track.name.split(".");
    const bone=bones[name];
    if(!bone||property!=="quaternion"||!/^(Hips|Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase))$/.test(name))continue;
    gait.push({bone,sample:track.createInterpolant(),target:new Quaternion()});
  }
  const hipTrack=walk.tracks.find(track=>track.name==="Hips.position").createInterpolant();
  const hipOffset=V();
  // Keep the room path authoritative. The downloaded clips include travel
  // in centimetres and a full turn in the hips, unlike the in-place walk.
  const samples=new WeakMap();
  const turnTracks=new WeakMap();
  function playClip(clip,phase,amount,kind){
    if(!clip||amount<=0)return;
    let tracks=samples.get(clip);
    if(!tracks){
      tracks=[];
      for(const track of clip.tracks){
        const [key,type]=track.name.replace(/^mixamorig/,"").split(".");
        const bone=bones[key];
        if(!bone||!gait.some(t=>t.bone===bone))continue;
        tracks.push({key,bone,type,sample:track.createInterpolant(),q:new Quaternion()});
      }
      samples.set(clip,tracks);
    }
    const sec=phase*clip.duration;
    for(const {bone,key,type,sample,q} of tracks){
      if(kind==="wave"&&/Leg|Foot|ToeBase|Hips/.test(key))continue;
      if(type==="position"&&key==="Hips"){
        const height=sample.evaluate(sec)[1]*.01;
        hipOffset.copy(hipLocal);
        hipOffset.y=height+.243/.76;
        bones.Hips.position.lerp(hipOffset,amount);
      }else if(type==="quaternion"){
        q.fromArray(sample.evaluate(sec)).normalize();
        if(kind==="turn"&&key==="Hips"){
          // The wrapper steers the character from their own desk to the camera.
          const forward=V(0,0,1).applyQuaternion(q);
          q.premultiply(new Quaternion().setFromAxisAngle(up,-Math.atan2(forward.x,forward.z)));
        }
        const gaze=key==="Head"||key==="Neck";
        bone.quaternion.slerp(q,gaze ? amount*.22 : amount);
      }
    }
    walking=true;
  }
  let walking=false;
  const front=small?V(0,0,-1):V(1,0,0);
  const right=small?V(1,0,0):V(0,0,1);
  const dir=(x,y,z)=>right.clone().multiplyScalar(x).addScaledVector(up,y).addScaledVector(front,z);
  const origin=rest.Hips.p;

  function set(b,q){
    b.quaternion.copy(rotation(b.parent).invert()).multiply(q);
    b.updateWorldMatrix(false,true);
  }
  function aim(b,child,delta){
    const from=rest[child.name].p.clone().sub(rest[b.name].p).normalize();
    set(b,new Quaternion().setFromUnitVectors(from,delta.normalize()).multiply(rest[b.name].q));
  }
  function chain(a,b,c,target,pole){
    const p=point(a),d=target.clone().sub(p);
    const l=rest[a.name].p.distanceTo(rest[b.name].p),m=rest[b.name].p.distanceTo(rest[c.name].p);
    const length=Math.min(l+m-.0001,d.length());
    d.normalize();
    const along=(l*l-m*m+length*length)/(2*length);
    const bend=pole.addScaledVector(d,-pole.dot(d)).normalize();
    aim(a,b,d.multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,l*l-along*along))));
    aim(b,c,target.clone().sub(point(b)));
  }
  function legs(withdraw,step){
    for(const side of ["Left","Right"]){
      const s=side==="Left"?-1:1;
      const foot=bones[side+"Foot"];
      const target=rest[foot.name].p.clone();
      target.y=small ? .208 : .131;
      if(small){
        // Keep Rakesh's knees below the cream drawer and legs clear of the notebook stack on the left
        target.addScaledVector(front,-.065);
        target.addScaledVector(right,s<0 ? .09 : .045);
      }
      target.lerp(origin.clone().add(dir(.112*s,-.434,.045)),withdraw);
      if(small)target.y+=.09*Math.sin(Math.PI*withdraw);
      target.y+=.046*Math.max(0,Math.sin(step*Math.PI*2)*s);
      const pole=front.clone().addScaledVector(right,s*(small?.10:.13));
      if(small)pole.addScaledVector(up,-.36*(1-withdraw));
      chain(bones[side+"UpLeg"],bones[side+"Leg"],foot,target,pole);
      set(foot,rest[foot.name].q);
    }
  }
  function pose(t,wrapper,returning,moves,waveTime=t,tabletT=t,uOverride=null){
    const u=uOverride!==null?uOverride:t-(small?1.75:0);
    if(walking){
      for(const {bone} of gait)bone.quaternion.copy(rest[bone.name].local);
      walking=false;
    }
    const rise=ramp(u,.57,1.56),turn=ramp(u,1.12,1.96);
    const stride=Math.min(1,Math.max(0,(u-1.74)/1.29));
    const weight=ramp(stride,0,.19)*(1-ramp(stride,.81,1));
    const progress=stride*stride*(3-2*stride)*.32+stride*.68;
    const lift=ramp(u,.12,.95);
    smile(ramp(u,.55,1.8));
    for(const side of ["Left","Right"])bones[side+"Shoulder"].quaternion.copy(rest[side+"Shoulder"].local);
    const pivot=origin.clone();
    pivot.addScaledVector(front,-.105*ramp(u,.1,.75));
    const destination=small?V(-.46,.811,.94):V(.24,.811,.94);
    const heading=Math.atan2(destination.x-pivot.x,destination.z-pivot.z);
    const yaw=small?-Math.PI:-Math.PI/2;
    const phase=Math.min(1,Math.max(0,(u-1.24)/.91));
    const pivotWeight=moves.turn?ramp(phase,0,.22)*(1-ramp(phase,.77,1)):0;
    let steering=turn;
    if(moves.turn)steering=phase;
    if(moves.turn&&phase>0&&phase<1){
      if(!turnTracks.has(moves.turn)){
        const hips=moves.turn.tracks.find(track=>track.name.endsWith("Hips.quaternion"));
        turnTracks.set(moves.turn,hips.createInterpolant());
      }
      const q=new Quaternion().fromArray(turnTracks.get(moves.turn).evaluate(phase*moves.turn.duration));
      const f=V(0,0,1).applyQuaternion(q);
      steering=Math.max(0,Math.min(1,(.05-Math.atan2(f.x,f.z))/Math.PI));
    }
    wrapper.rotation.y=yaw*steering+heading*weight;
    wrapper.position.copy(pivot.lerp(destination,progress)).sub(origin.clone().applyQuaternion(wrapper.quaternion));

    bones.Hips.position.copy(hipLocal);
    bones.Hips.position.y+=.246*rise/.76;
    wrapper.position.y=0;
    scene.updateWorldMatrix(true,true);
    frame.copy(scene.matrixWorld).invert();
    legs(ramp(u,.02,1.19),turn);
    bones.Head.quaternion.copy(rest.Head.local);
    bones.Head.rotateX(-.46*rise);
    bones.Head.updateWorldMatrix(false,true);
    for(const side of ["Left","Right"]){
      const s=side==="Left"?-1:1;
      const arm=bones[side+"Arm"],elbow=bones[side+"ForeArm"],hand=bones[side+"Hand"];
      const wave=s>0&&!returning&&!moves.wave?ramp(waveTime,4.8,5.28)*(1-ramp(waveTime,6.27,6.8)):0;
      const swing=Math.sin((waveTime-5.28)*(small?8.2:7.4)+(small ? .6:0))*.42*wave;
      const release=small?ramp(tabletT,s<0?1.44:.12,s<0?2.16:.91):lift;
      const goal=rest[hand.name].p.clone();
      if(small&&s<0){
        const reach=ramp(tabletT,0,1.44);
        goal.lerp(V(-1.015,.844,-.63),reach);
        goal.y+=.066*Math.sin(reach*Math.PI);
      }
      const shoulder=point(arm);
      const down=shoulder.clone().add(dir(.095*s,-.376,.07));
      const high=shoulder.clone().add(dir(.215+.175*Math.sin(swing),.078+.175*Math.cos(swing),.122));
      goal.lerp(down.lerp(high,wave),release);
      const pole=rest[elbow.name].p.clone().sub(rest[arm.name].p).normalize().lerp(dir(s,-.7,-.45),release).lerp(dir(1,-1,.5),wave);
      chain(arm,elbow,hand,goal,pole);
      const handQ=rest[hand.name].q.clone();
      const middle=bones[side+"HandMiddle1"];
      const axis=rest[middle.name].p.clone().sub(rest[hand.name].p).normalize();
      const relaxed=new Quaternion().setFromUnitVectors(axis,dir(.1*s,-1,.15).normalize()).multiply(handQ);
      handQ.slerp(relaxed,release);
      if(wave){
        const vertical=dir(Math.sin(swing),Math.cos(swing),0);
        const palm=new Quaternion().setFromUnitVectors(axis,vertical).multiply(rest[hand.name].q);
        const lateral=rest.RightHandIndex1.p.clone().sub(rest.RightHandPinky1.p).applyQuaternion(rest.RightHand.q.clone().invert()).applyQuaternion(palm);
        const twist=Math.atan2(lateral.dot(front),lateral.dot(right)*Math.cos(swing)-lateral.y*Math.sin(swing));
        palm.premultiply(new Quaternion().setFromAxisAngle(vertical,-twist));
        handQ.slerp(palm,wave);
      }
      set(hand,handQ);
      for(const finger of ["Index","Middle","Ring","Pinky","Thumb"])for(let j=1;j<=3;j++){
        const b=bones[side+"Hand"+finger+j];
        b.quaternion.copy(rest[b.name].local);
        const relaxedFinger=relaxedFingers.get(b.name);
        if(relaxedFinger)b.quaternion.slerp(relaxedFinger,release);
      }
      const blend=ramp(u,.52,1.52)*(1-wave);
      for(const {bone,q} of relaxedArms[side])bone.quaternion.slerp(q,blend);
    }
    if(weight>0&&!moves.strut){
      walking=true;
      const sec=stride*walk.duration;
      for(const {bone,sample,target} of gait){
        target.fromArray(sample.evaluate(sec)).normalize();
        bone.quaternion.slerp(target,weight);
      }
      // Preserve the vertical bounce with the soles at the tiled floor level.
      hipOffset.fromArray(hipTrack.evaluate(sec));
      hipOffset.y+=(.024+.219)/.76;
      bones.Hips.position.lerp(hipOffset,weight);
    }
    playClip(moves.strut,stride,weight,"walk");
    playClip(moves.turn,phase,pivotWeight,"turn");
    if(!returning&&moves.wave){
      // Play once. Blend into and out of the endpoint poses of short clips.
      const elapsed=waveTime-4.8;
      const duration=Math.min(2,moves.wave.duration/(moves.waveSpeed||1));
      const lead=Math.min(.35,(2-duration)/2);
      const phase=Math.max(0,Math.min(1,(elapsed-lead)/duration));
      const fade=Math.max(lead,.24);
      playClip(moves.wave,phase,ramp(elapsed,0,fade)*(1-ramp(elapsed,lead+duration-(fade-lead),2*lead+duration)),"wave");
    }
  }
  const hipLocal=bones.Hips.position.clone();
  legs(0,0);
  function faceCamera(wrapper,view,t,uOverride=null){
    const amount=ramp(uOverride!==null?uOverride:t-(small?1.75:0),2.38,3.04);
    if(!amount)return;
    const yaw=(small?-Math.PI:-Math.PI/2)+Math.atan2(view.x,view.z);
    const pivot=origin.clone().applyQuaternion(wrapper.quaternion).add(wrapper.position);
    wrapper.rotation.y+=(yaw-wrapper.rotation.y)*amount;
    wrapper.position.copy(pivot).sub(origin.clone().applyQuaternion(wrapper.quaternion));
    bones.Head.rotateX(-Math.min(.45,Math.asin(view.y))*.8*amount);
  }
  return {pose,faceCamera,reset(){
    smile(0);
    bones.Hips.position.copy(hipLocal);
    for(const [key,b] of Object.entries(bones))b.quaternion.copy(rest[key].local);
    scene.updateWorldMatrix(true,true);
    frame.copy(scene.matrixWorld).invert();
    legs(0,0);
  }};
}

export function Performer({scene,name,storyRef,moves,children,clip,walk,preview:override}){
  const live=useRef(null),view=useRef(V());
  const wasMoving=useRef(false),idle=useRef(),holding=useRef(false);
  const group=useRef(),actor=useRef(),wasPlaying=useRef(false);
  useLayoutEffect(()=>{
    if(name.endsWith("Character")){
      actor.current=rig(scene,name==="BrotherCharacter",clip,walk);
      idle.current=idleMotion(scene,clip,name==="BrotherCharacter");
    }
  },[scene,name,clip,walk]);
  useFrame(({camera,clock})=>{
    const g=group.current;
    const story=storyRef?.current;
    const isBrother=name==="BrotherCharacter"||name==="BrotherChair"||name==="Tablet";
    const st=story?scrollActorState(story,isBrother,performance.now()):{active:false};
    if(!st.active){
      if(wasPlaying.current){
        g.rotation.set(0,0,0);
        g.position.set(0,0,0);
        actor.current?.reset();
        live.current=null;
        wasMoving.current=holding.current=false;
        wasPlaying.current=false;
      }
      return;
    }
    wasPlaying.current=true;
    const {t,u,tabletT,returning,holding:isHolding,waveTime}=st;
    const moveSet=moves||emptyMoves();
    const personKey=name==="BrotherCharacter"?"Rakesh":"Nitesh";
    const personMoves=moveSet[personKey]||emptyMoves()[personKey];
    if(actor.current){
      if(wasMoving.current)idle.current.apply(0,0);
      const preview=override??personMoves.idle;
      const testing=isHolding && preview && "wave" in preview;
      const restore=live.current?.testing && !testing;
      if(testing){
        if(live.current?.clip!==preview)live.current={clip:preview,at:clock.elapsedTime,testing:true};
        actor.current.pose(4.8,g,false,preview,4.8+Math.min(2,clock.elapsedTime-live.current.at),4.8,3.05);
      }else if(!holding.current||!isHolding||restore||returning){
        actor.current.pose(t,g,returning,personMoves,waveTime,tabletT,u);
      }
      const moving=ramp(u,.6,1.55);
      if(!holding.current||!isHolding||testing||restore||returning)idle.current.capture();
      holding.current=isHolding;
      wasMoving.current=moving>0;
      if(testing){idle.current.apply(clock.elapsedTime,moving)}
      else if(holding.current&&preview){
        if(live.current?.clip!==preview){
          live.current={clip:preview,at:clock.elapsedTime,apply:previewMotion(scene,preview,name==="BrotherCharacter")};
        }
        const age=clock.elapsedTime-live.current.at;
        live.current.apply(age,ramp(age,0,.28));
      }else{
        live.current=null;
        if(moving)idle.current.apply(clock.elapsedTime,moving);
      }
      actor.current.faceCamera(g,camera.getWorldDirection(view.current).negate(),t,u);
      return;
    }
    if(name==="Tablet"){
      const f=ramp(tabletT,0,1.44);
      const center=V(-.765,.965,-.521);
      g.rotation.x=-1.1*f;
      g.position.copy(center.clone().lerp(V(-1.091,.807,-.706),f)).sub(center.applyQuaternion(g.quaternion));
      g.position.y+=.068*Math.sin(Math.PI*f);
    }
    else if(name==="BrotherChair")g.position.set(-.59*ramp(t,2.39,3.43),0,.43*ramp(t,1.83,2.95));
    else if(name==="MainChair")g.position.set(-.45*ramp(t,.08,1.46),0,-.10*ramp(t,.8,1.55));
  });
  return <group ref={group}>{children}</group>;
}
