import {Float32BufferAttribute, CanvasTexture, CatmullRomCurve3, ClampToEdgeWrapping, Mesh, MeshStandardMaterial, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace, TextureLoader, TubeGeometry, Vector3} from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

const prepared = new WeakSet();
let curtainTextureCache = null;

function getCurtainDamaskTexture(){
  if(!curtainTextureCache){
    curtainTextureCache = new TextureLoader().load("/Textures/curtain-damask.jpg");
    curtainTextureCache.colorSpace = SRGBColorSpace;
    curtainTextureCache.wrapS = MirroredRepeatWrapping;
    curtainTextureCache.wrapT = ClampToEdgeWrapping;
    curtainTextureCache.anisotropy = 8;
  }
  return curtainTextureCache;
}

// Map the real photographed damask curtain cleanly across the pleated cloth folds.
function applyCurtainDamask(mesh){
  const geometry = mesh.geometry.clone();
  const pos = geometry.attributes.position;
  let zMin = Infinity, zMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for(let i = 0; i < pos.count; i++){
    const y = pos.getY(i), z = pos.getZ(i);
    if(z < zMin) zMin = z;
    if(z > zMax) zMax = z;
    if(y < yMin) yMin = y;
    if(y > yMax) yMax = y;
  }
  const uvs = new Float32Array(pos.count * 2);
  const zSpan = Math.max(0.001, zMax - zMin);
  const ySpan = Math.max(0.001, yMax - yMin);
  for(let i = 0; i < pos.count; i++){
    // Use 2%..88% horizontally to avoid the bright edge slit on the far right of the reference photo
    const u = 0.02 + ((pos.getZ(i) - zMin) / zSpan) * 0.86;
    const v = (pos.getY(i) - yMin) / ySpan;
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  mesh.geometry = geometry;
  const m = mesh.material;
  m.map = getCurtainDamaskTexture();
  m.color.set(0xffffff);
  m.roughness = 0.82;
  m.metalness = 0.02;
  m.needsUpdate = true;
}

// Washed vintage denim texture: "blue" (Nitesh's indigo washed jeans) or "grey" (Rakesh's stone-grey jeans).
function denimTexture(variant){
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const isBlue = variant === "blue";

  // Base denim tone
  ctx.fillStyle = isBlue ? "#2d4568" : "#565650";
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical washed fading streaks (front-thigh stone-wash feel)
  const washes = isBlue
    ? [
        [140, 220, 170, "rgba(156, 152, 134, 0.44)"],
        [375, 250, 165, "rgba(148, 154, 146, 0.38)"],
        [256, 360, 190, "rgba(110, 135, 165, 0.30)"],
        [135, 110, 110, "rgba(25, 40, 65, 0.32)"],
        [390, 420, 120, "rgba(24, 38, 62, 0.28)"],
      ]
    : [
        [145, 230, 175, "rgba(176, 174, 166, 0.46)"],
        [370, 240, 165, "rgba(168, 166, 158, 0.42)"],
        [256, 355, 185, "rgba(150, 149, 142, 0.30)"],
        [130, 100, 120, "rgba(48, 48, 44, 0.34)"],
        [395, 430, 125, "rgba(44, 44, 40, 0.30)"],
      ];
  for(const [cx, cy, r, col] of washes){
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Horizontal subtle thigh whisker fade lines
  ctx.strokeStyle = isBlue ? "rgba(182, 184, 172, 0.14)" : "rgba(210, 208, 198, 0.14)";
  ctx.lineWidth = 3;
  for(let y = 24; y < size; y += 36){
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + 6, 350, y - 5, size, y + 2);
    ctx.stroke();
  }

  // Authentic diagonal denim twill weave grain
  ctx.strokeStyle = isBlue ? "rgba(215, 228, 245, 0.085)" : "rgba(232, 230, 224, 0.085)";
  ctx.lineWidth = 1.2;
  for(let i = -size; i < size * 2; i += 4){
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.strokeStyle = isBlue ? "rgba(15, 24, 40, 0.12)" : "rgba(24, 24, 22, 0.12)";
  for(let i = -size; i < size * 2; i += 6){
    ctx.beginPath();
    ctx.moveTo(i + 2, 0);
    ctx.lineTo(i + size + 2, size);
    ctx.stroke();
  }

  // Fine cotton speckle noise for realistic denim fabric texture
  for(let k = 0; k < 2600; k++){
    const x = (k * 97) % size;
    const y = (k * 173 + (k >> 3) * 19) % size;
    ctx.fillStyle = k % 2 === 0
      ? (isBlue ? "rgba(210,222,238,0.09)" : "rgba(230,228,220,0.09)")
      : "rgba(12,16,24,0.09)";
    ctx.fillRect(x, y, 2, 1);
  }

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 4;
  return map;
}

// Dark olive-green & black ombre/shadow plaid flannel shirt (Rakesh's reference shirt).
function olivePlaidShirt(){
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");

  // Rich olive-moss flannel base
  ctx.fillStyle = "#485441";
  ctx.fillRect(0, 0, size, size);

  // Soft ombre dark-charcoal horizontal & vertical plaid bands
  const bandPositions = [0, 256];
  for(const pos of bandPositions){
    // Horizontal dark band with soft flannel edge gradient
    const hg = ctx.createLinearGradient(0, pos, 0, pos + 150);
    hg.addColorStop(0, "rgba(18, 22, 18, 0.78)");
    hg.addColorStop(0.22, "rgba(16, 20, 16, 0.86)");
    hg.addColorStop(0.72, "rgba(22, 27, 21, 0.78)");
    hg.addColorStop(1, "rgba(42, 50, 38, 0)");
    ctx.fillStyle = hg;
    ctx.fillRect(0, pos, size, 150);

    // Vertical dark band with soft flannel edge gradient
    const vg = ctx.createLinearGradient(pos, 0, pos + 150, 0);
    vg.addColorStop(0, "rgba(18, 22, 18, 0.76)");
    vg.addColorStop(0.22, "rgba(15, 19, 15, 0.84)");
    vg.addColorStop(0.72, "rgba(22, 27, 21, 0.74)");
    vg.addColorStop(1, "rgba(42, 50, 38, 0)");
    ctx.fillStyle = vg;
    ctx.fillRect(pos, 0, 150, size);

    // Fine thin black accent pin-stripes through the olive checks (matches reference plaid)
    ctx.fillStyle = "rgba(16, 20, 16, 0.55)";
    for(const off of [178, 194, 210]){
      ctx.fillRect(0, pos + off, size, 4);
      ctx.fillRect(pos + off, 0, 4, size);
    }
    // Subtle lighter sage highlight stripes
    ctx.fillStyle = "rgba(104, 118, 94, 0.24)";
    for(const off of [166, 224]){
      ctx.fillRect(0, pos + off, size, 5);
      ctx.fillRect(pos + off, 0, 5, size);
    }
  }

  // Brushed flannel diagonal twill cross-weave
  ctx.strokeStyle = "rgba(210, 220, 202, 0.055)";
  ctx.lineWidth = 1;
  for(let i = -size; i < size * 2; i += 4){
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(10, 12, 10, 0.08)";
  for(let i = 0; i < size; i += 4){
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = 4;
  return map;
}

// Each tape and its diodes are exported as indexed quads in room coordinates.
function edgeGeometry(mesh,blue){
  const geometry=mesh.geometry.clone();
  const pos=geometry.attributes.position;
  const index=geometry.index.array;
  const kept=[],side=[];
  for(let i=0;i<index.length;i+=3){
    const face=[index[i],index[i+1],index[i+2]];
    if(blue && face.every(v=>pos.getX(v)>-.185))continue;
    kept.push(...face);
    if(!blue && face.every(v=>pos.getZ(v)>.745))side.push(...face);
  }
  geometry.setIndex(kept);
  if(side.length){
    const left=geometry.clone();
    left.setIndex(side.reverse());
    left.scale(1,1,-1);
    left.translate(0,0,.746-1.206);
    mesh.geometry=mergeGeometries([geometry,left]);
  }else mesh.geometry=geometry;
}

// A repeating contour print with wandering, nested lines.
function fabric(){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#23232c";
  ctx.fillRect(0,0,512,512);
  ctx.strokeStyle="#676572";
  ctx.lineWidth=2.6;
  for(let i=-1;i<=3;i++)for(let j=-1;j<=3;j++){
    const x=i*256+(j%2===0?30:135),y=j*256+90;
    for(const r of [39,92,122]){
      ctx.beginPath();
      for(let k=0;k<=100;k++){
        const t=k*Math.PI/50;
        const a=r*(1+.21*Math.cos(3*t+i*Math.PI)+.13*Math.sin(5*t+j*Math.PI));
        ctx.lineTo(x+a*Math.cos(t),y+a*.86*Math.sin(t));
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  map.flipY=false;
  map.wrapS=map.wrapT=RepeatWrapping;
  map.repeat.set(5,5);
  return map;
}

function waves(head){
  const pieces=[];
  function strand(coords,radius){
    const line=new CatmullRomCurve3(coords.map(p=>new Vector3(...p).multiplyScalar(.001)));
    const tube=new TubeGeometry(line,16,radius*.001,7,false);
    const pos=tube.attributes.position;
    for(let k=0;k<=16;k++){
      const center=line.getPointAt(k/16);
      const width=.04+.96*Math.pow(Math.sin(Math.PI*k/16),.55);
      for(let j=0;j<=7;j++){
        const i=8*k+j;
        const p=new Vector3().fromBufferAttribute(pos,i).lerp(center,1-width);
        pos.setXYZ(i,p.x,p.y,p.z);
      }
    }
    pieces.push(tube);
  }
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const z=110-i*18, lift=15*Math.cos((z-37)*.018)+5*Math.sin(i*2.4+s);
      const curl=9*Math.sin(i*3.8+s);
      strand([[s*5,190,z-8],[s*(24+curl),202+lift,z-10],[s*52,200+lift,z+curl],
        [s*(73+curl*.45),175+lift,z+17],[s*84,152+lift,z+curl],[s*83,116+lift,z-12],
        [s*74,101+lift,z-3]],14+i%4);
    }
    for(let i=0;i<4;i++){
      strand([[s*3,173,104],[s*20,203-i*7,114],[s*49,196-i*8,120],
        [s*72,169-i*7,108],[s*90,152-i*10,76],[s*84,112-i*6,57]],12);
    }
  }
  strand([[16,188,114],[6,166,132],[-4,143,133],[0,119,125],[12,109,121],[15,116,120]],6);
  const hair=new Mesh(mergeGeometries(pieces),new MeshStandardMaterial({color:0x171520,roughness:.66}));
  hair.name="Swept waves";
  hair.castShadow=true;
  hair.frustumCulled=false;
  head.add(hair);
}

export function prepareDetails(scene,name){
  if(prepared.has(scene))return;
  if(name==="MainCharacter")waves(scene.getObjectByName("Head"));
  scene.traverse(o=>{
    if(!o.isMesh)return;
    if(name==="BlueLED"||name==="YellowLED")edgeGeometry(o,name==="BlueLED");
    if(name==="Notebooks"){
      const g=o.geometry.clone();
      g.translate(-.035,0,-.14);
      o.geometry=g;
      return;
    }
    if(name==="Curtain"){
      if(o.material?.name==="Curtain black floral"){
        o.visible=false;
      }else if(o.material?.name==="Curtain ivory"){
        applyCurtainDamask(o);
      }
      return;
    }
    if(name==="BrotherCharacter"){
      const m=o.material;
      if(m.name==="Wolf3D_Outfit_Top"){
        m.map=olivePlaidShirt();
        m.color.set(0xffffff);
        m.roughness=.92;
        m.metalness=.02;
        if(m.normalScale)m.normalScale.set(.4,.4);
        m.needsUpdate=true;
      }else if(m.name==="Wolf3D_Outfit_Bottom"){
        m.map=denimTexture("grey");
        m.metalnessMap=null;
        m.roughnessMap=null;
        m.color.set(0xffffff);
        m.roughness=.88;
        m.metalness=.03;
        if(m.normalScale)m.normalScale.set(.32,.32);
        m.needsUpdate=true;
      }else if(m.name==="Wolf3D_Skin"){
        m.emissive.set("#4a2d20");
        m.emissiveIntensity=.14;
      }
      return;
    }
    if(name!=="MainCharacter")return;
    fullerBuild(o);
    const m=o.material;
    if(m.name==="Wolf3D_Outfit_Top"){
      m.map=fabric();
      m.color.set(0xffffff);
      m.roughness=.92;
    }else if(m.name==="Wolf3D_Outfit_Bottom"){
      m.map=denimTexture("blue");
      m.metalnessMap=null;
      m.roughnessMap=null;
      m.color.set(0xffffff);
      m.roughness=.88;
      m.metalness=.03;
      if(m.normalScale)m.normalScale.set(.32,.32);
      m.needsUpdate=true;
    }else if(m.name==="Wolf3D_Skin"){
      m.emissive.set("#4a2d20");
      m.emissiveIntensity=.14;
    }else if(m.name==="Wolf3D_Hair"){
      m.map=null;
      m.color.set(0x16151e);
      m.roughness=.56;
    }
  });
  prepared.add(scene);
}

// Shape the main avatar in its bind pose, keeping the animated skeleton intact.
function fullerBuild(mesh){
  const name=mesh.material.name;
  if(!["Wolf3D_Skin","Wolf3D_Outfit_Top","Wolf3D_Outfit_Bottom"].includes(name))return;
  const geometry=mesh.geometry.clone();
  const {position,skinIndex,skinWeight}=geometry.attributes;
  const fade=(a,b,v)=>{
    const u=Math.min(1,Math.max(0,(v-a)/(b-a)));
    return u*u*(3-2*u);
  };
  const skin=name==="Wolf3D_Skin";
  const colors=skin?new Float32BufferAttribute(new Float32Array(position.count*3),3):null;
  for(let i=0;i<position.count;i++){
    let x=position.getX(i),y=position.getY(i),z=position.getZ(i)+.28;
    const side=Math.abs(z);
    if(skin){
      const neck=1-fade(.987,1.025,y);
      const jaw=fade(.982,1.004,y)*(1-fade(1.008,1.079,y));
      const cheek=fade(1.03,1.067,y)*(1-fade(1.067,1.099,y));
      const outer=fade(.006,.036,side);
      const beard=fade(.995,1.013,y)*(1-fade(1.019+side*.55,1.031+side*.56,y))*fade(.598,.64,x);
      const shade=1-.58*beard*(.55+.45*outer);
      colors.setXYZ(i,shade,shade,shade);
      z*=1+.24*neck+outer*(.175*jaw+.058*cheek);
      x+=(x-.594)*.21*neck+.002*cheek*outer*fade(.65,.685,x);
      y+=.002*jaw*(1-outer)-.004*jaw*outer;
    }else if(name==="Wolf3D_Outfit_Top"){
      let sleeve=0,forearm=0;
      for(let j=0;j<4;j++){
        const bone=mesh.skeleton.bones[skinIndex.array[4*i+j]].name;
        const weight=skinWeight.array[4*i+j];
        if(/Arm|Hand/.test(bone))sleeve+=weight;
        if(/ForeArm|Hand/.test(bone))forearm+=weight;
      }
      const chest=fade(.68,.89,y)*(1-fade(.92,1.01,y));
      const torso=1-sleeve;
      const center=.61-.03*fade(.63,.93,y);
      z*=1+(.16+.045*chest)*torso+.065*(sleeve-forearm);
      x+=(x-center)*((.14+.085*chest)*torso+.105*(sleeve-forearm));
    }else{
      const hips=fade(.17,.49,y);
      z*=1+.095*hips;
      x+=(x-.61)*.08*hips;
    }
    position.setXYZ(i,x,y,z-.28);
  }
  if(skin){
    geometry.setAttribute("color",colors);
    mesh.material.vertexColors=true;
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mesh.geometry=geometry;
}



