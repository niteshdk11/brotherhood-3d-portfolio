import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, Quaternion, Vector3, SRGBColorSpace } from "three";
import slide from "./slideInUp.css?raw";

// Convert Animate.css 3.7.2 slideInUp keyframes to screen-height units.
const [from,to] = [...slide.matchAll(/translate3d\(0, (\d+)%?, 0\)/g)].map(m=>Number(m[1])/100);
const ease = x => 1 - (1-Math.min(1,Math.max(0,x)))**3;
function screenAnimation(material) {
  const {map,emissiveMap}=material;
  const canvas=document.createElement("canvas");
  canvas.width=192;
  canvas.height=384;
  const ctx=canvas.getContext("2d");
  const texture=new CanvasTexture(canvas);
  texture.flipY=false;
  texture.colorSpace=SRGBColorSpace;
  material.map=material.emissiveMap=texture;
  function page(i,y) {
    ctx.save();
    ctx.translate(0,y);
    if(i===0) ctx.drawImage(map.image,0,0,192,384);
    else {
      const gradient=ctx.createLinearGradient(0,0,0,384);
      gradient.addColorStop(0,i===1?"#291545":"#044260");
      gradient.addColorStop(.63,i===1?"#ff9462":"#60e2cb");
      gradient.addColorStop(1,"#101323");
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,192,384);
      ctx.fillStyle="#fff3bf";
      ctx.beginPath();
      ctx.arc(i===1?70:120,145,34,0,Math.PI*2);
      ctx.fill();
      for(let k=0;k<3;k++){
        ctx.fillStyle=["#384364","#202443","#101325"][k];
        ctx.beginPath();
        ctx.moveTo(0,384);
        for(let x=0;x<=192;x+=4)ctx.lineTo(x,210+37*k+24*Math.sin(x*.034+i+k*2));
        ctx.lineTo(192,384);
        ctx.fill();
      }
      ctx.fillStyle="white";
      ctx.font="bold 16px sans-serif";
      ctx.fillText("Reels",10,26);
      ctx.fillText("♥",166,269);
      ctx.fillText("↗",166,304);
      ctx.font="bold 12px sans-serif";
      ctx.fillText("@portfolio.3d",10,336);
      ctx.fillText(i===1?"Sunset ridge":"Blue hour",10,358);
    }
    ctx.restore();
  }
  let last=-1;
  return {update(i,p){
    const y=Math.round((from+(to-from)*p)*384);
    if(last===i*400+y)return;
    last=i*400+y;
    page(i,y-384);
    page((i+1)%3,y);
    texture.needsUpdate=true;
  }, dispose(){
    Object.assign(material,{map,emissiveMap});
    texture.dispose();
  }};
}
// Tablet coordinates in the shared GLB export frame. Depth points toward the viewer.
function tabletGrip(scene) {
  scene.updateWorldMatrix(true,true);
  const get=name=>scene.getObjectByName(name);
  const original=new Map();
  const normal=new Vector3(0,.454,.891).normalize();
  const up=new Vector3(0,normal.z,-normal.y);
  const base=new Vector3(-.765,.885709,-.505642).addScaledVector(normal,.022);
  const frame=scene.matrixWorld.clone().invert();
  const point=bone=>bone.getWorldPosition(new Vector3()).applyMatrix4(frame);
  const local=p=>{p.sub(base);return new Vector3(p.x,p.dot(up),p.dot(normal));};
  function aim(bone,delta){
    if(!original.has(bone))original.set(bone,bone.quaternion.clone());
    const inverse=bone.parent.matrixWorld.clone().invert().multiply(scene.matrixWorld);
    const current=bone.children[0].position.clone().normalize().applyQuaternion(original.get(bone));
    bone.quaternion.setFromUnitVectors(current,delta.transformDirection(inverse)).multiply(original.get(bone));
    bone.updateWorldMatrix(false,true);
  }
  for(const side of ["Left","Right"]){
    const sign=side==="Left"?-1:1;
    const arm=get(side+"ForeArm"),hand=get(side+"Hand");
    const offset=new Vector3(sign*.026,.018,.009);
    aim(arm,point(hand).sub(point(arm)).add(offset));
  
    const index=get(side+"HandIndex1");
    const wrist=point(hand);
    const target=point(index).sub(wrist).addScaledVector(normal,sign<0?-.022:-.005);
    const turn=new Quaternion().setFromUnitVectors(point(index).sub(wrist).normalize(),target.normalize());
    aim(hand,point(hand.children[0]).sub(wrist).applyQuaternion(turn));
    for(const [i,finger] of ["Index","Middle","Ring","Pinky"].entries()){
      for(let j=1;j<=3;j++){
        const bone=get(side+"Hand"+finger+j);
        const p=local(point(bone));
        const depth=Math.max(-.85,Math.min(.85,(-.021-p.z)*40));
        aim(bone,new Vector3(-sign*(.67+.1*i),0,0).addScaledVector(up,.66+(sign<0?.06:-.08)-.2*i-.14*j).addScaledVector(normal,depth));
      }
    }
  }

  function thumb(side,angle,lift){
    const sign=side==="Left"?1:-1;
    for(let j=1;j<=3;j++){
      const bone=get(side+"HandThumb"+j);
      const p=local(point(bone));
      const a=angle+(j-2)*.16;
      const length=point(bone.children[0]).distanceTo(point(bone));
      const dz=([0,.017,.014,.0075][j]+lift-p.z)/length;
      const r=Math.sqrt(Math.max(0,1-dz*dz));
      aim(bone,new Vector3(sign*Math.sin(a)*r,0,0).addScaledVector(up,Math.cos(a)*r).addScaledVector(normal,dz));
    }
  }
  thumb("Left",.32,0);
  let last=-1;
  function update(i,p,t){
    if(t<2.16||t>3.32)t=0;
    if(t===last)return;
    last=t;
    const contact=smooth((t-2.16)/.21)-smooth((t-2.68)/.15);
    const swipe=smooth((t-2.39)/.29)-smooth((t-2.84)/.48);
    thumb("Right",1.06-.54*swipe,.006*(1-contact));
  }
  update(0,0,0);
  return {update,dispose(){original.forEach((q,b)=>b.quaternion.copy(q))}};
}
function smooth(t){
  const x=Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
}
function scrollProgress(t){
  if(t<2.68)return .35*smooth((t-2.39)/.29);
  return .35+.65*ease((t-2.68)/.42);
}
export default function Scroll({scene,scrolling,paused}) {
  const animation=useRef();
  useLayoutEffect(()=>{
    scene.traverse(o=>{
      if(o.material?.name==="Portfolio profile display")animation.current=screenAnimation(o.material);
      if(o.name==="RightHandThumb1")animation.current=tabletGrip(scene);
    });
    return ()=>animation.current?.dispose();
  },[scene,scrolling]);
  useFrame(({clock})=>{
    if(!scrolling||paused)return;
    const t=clock.elapsedTime%3.6;
    animation.current?.update(Math.floor(clock.elapsedTime/3.6)%3,scrollProgress(t),t);
  });
  return null;
}





