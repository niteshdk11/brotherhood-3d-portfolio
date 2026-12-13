import {useEffect,useState} from "react";
import {FBXLoader} from "three/examples/jsm/loaders/FBXLoader.js";
import {Quaternion,Vector3} from "three";

const choices=["Standing Idle","Breathing Idle","Sad Idle","Happy Idle","Neutral Idle","Idle","Idle (1)","Idle (2)"];
export const waves=["Original wave","Waving","Waving (1)","Waving (2)","Waving Gesture"];
const cache=new Map();
export function loadClip(name){
  if(!cache.has(name)){
    const url="/animations/downladoded/"+encodeURIComponent(name)+".fbx";
    const pending=new FBXLoader().loadAsync(url).then(asset=>{
      const clip=asset.animations[0];
      if(!clip?.duration)throw Error("No animation");
      return clip;
    }).catch(error=>{cache.delete(name);throw error});
    cache.set(name,pending);
  }
  return cache.get(name);
}

export function useIdleChoice(){
  const [name,setName]=useState("");
  const [clip,setClip]=useState(null);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    let active=true;
    if(name===waves[0]){setClip({wave:null});setStatus("");return}
    if(!choices.includes(name)&&!waves.includes(name)){
      setClip(null);
      setStatus("");
      return;
    }
    setStatus("Loading…");
    loadClip(name).then(next=>{
      if(active){setClip(waves.includes(name)?{wave:next}:next);setStatus("")}
    }).catch(()=>{if(active)setStatus("Could not load this clip. Choose another.")});
    return ()=>{active=false};
  },[name]);
  useEffect(()=>{
    if(!clip||!("wave" in clip)||status)return;
    const id=setTimeout(()=>setName(""),2100);
    return ()=>clearTimeout(id);
  },[clip,status]);
  const picker=<div className="idlePicker">
    <select aria-label="Standing animation" aria-busy={!!status} value={name} onChange={e=>setName(e.target.value)}>
      <optgroup label="Waves">{waves.map(w=><option key={w} value={w}>{w}</option>)}</optgroup>
      <optgroup label="Idle poses">
      <option value="">Individual idles</option>
      {choices.map((key,i)=><option key={key} value={key}>{!key.startsWith("Idle")?key:"Normal Idle "+(i-4)}</option>)}
      </optgroup>
    </select>
    {status&&<span role="status">{status}</span>}
  </div>;
  return {clip,picker};
}

// Reference rotations from the first frame of downladoded/Idle.fbx.
// Applying changes relative to this pose keeps each avatar's sleeve clearance.
const reference={
  Spine:[-.05111,.01111,.02503,.99832],Spine1:[.01009,.0008,.01385,.99985],
  Spine2:[.02275,.00117,.01389,.99964],Neck:[.04908,-.00135,.00379,.99879],
  Head:[-.06596,.01203,-.00003,.99775],
  RightShoulder:[-.62909,.45996,-.50364,-.37286],RightArm:[.45168,-.26494,-.2323,.81965],
  RightForeArm:[0,0,-.05838,.99829],RightHand:[.05903,.17514,-.00595,.98275],
  LeftShoulder:[-.62878,-.45916,.48718,-.39556],LeftArm:[.53131,.18582,.2039,.80101],
  LeftForeArm:[0,0,.01273,.99992],LeftHand:[.0483,-.28489,.02683,.95697]
};

export function previewMotion(scene,clip,small){
  const tracks=[];
  let hipsTrack;
  for(const track of clip.tracks){
    const [name,type]=track.name.replace(/^mixamorig/,"").split(".");
    if(name==="Hips"&&type==="position")hipsTrack=track.createInterpolant();
    if(type!=="quaternion"||!reference[name])continue;
    const bone=scene.getObjectByName(name);
    if(!bone)continue;
    tracks.push({bone,sample:track.createInterpolant(),base:bone.quaternion.clone(),
      inverse:new Quaternion().fromArray(reference[name]).normalize().invert(),q:new Quaternion()});
  }
  const hips=scene.getObjectByName("Hips");
  const origin=hips.position.clone(),offset=new Vector3();
  const zero=new Vector3().fromArray(hipsTrack.evaluate(0));
  return (age,weight)=>{
    const sec=(age+(small?.19*clip.duration:0))%clip.duration;
    // FBX translations are centimetres. Limit sway so the feet stay planted.
    offset.fromArray(hipsTrack.evaluate(sec)).sub(zero).multiplyScalar(.01);
    offset.y=Math.max(-.04,Math.min(.04,offset.y));
    hips.position.copy(origin).addScaledVector(offset.clampLength(0,.065),weight);
    for(const t of tracks){
      t.q.fromArray(t.sample.evaluate(sec)).normalize().premultiply(t.inverse).premultiply(t.base);
      t.bone.quaternion.copy(t.base).slerp(t.q,weight);
    }
  };
}
