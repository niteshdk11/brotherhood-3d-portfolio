import {Performer} from './Greeting';
import {prepareDetails} from "./RoomDetails";
import {NoticeBoardPlane} from "./NoticeBoard";
import Scroll from './Scroll';
import { memo, Suspense, useEffect, useMemo, useRef } from "react";
import { useFBX, useGLTF, TransformControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Box3, Vector3, Quaternion, Color } from "three";

const CHARACTER_PARTS = new Set(["MainCharacter", "BrotherCharacter"]);
const ANIMATED_PROPS = new Set(["Tablet", "MainChair", "BrotherChair"]);

function Typing({ scene }) {
  const { animations } = useFBX("/animations/Typing.fbx");
  const clip = animations[0];
  const tracks = useMemo(() => clip.tracks.flatMap(track => {
    const [name, property] = track.name.split(".");
    const bone = scene.getObjectByName(name);
    if (!bone || property !== "quaternion" || !/Hand|ForeArm|Spine|Head$/.test(name)) return [];
    return [{
      bone, rest: bone.quaternion.clone(), sample: track.createInterpolant(),
      inverse: new Quaternion().fromArray(track.values).invert(),
      weight: name.includes("Hand") ? (name.endsWith("Hand") ? .22 : .46) : .055,
      offset: new Quaternion()
    }];
  }), [scene, clip]);
  useEffect(() => () => tracks.forEach(t => t.bone.quaternion.copy(t.rest)), [tracks]);
  useFrame(({clock}) => {
    for (const t of tracks) {
      t.offset.fromArray(t.sample.evaluate(clock.elapsedTime % clip.duration)).premultiply(t.inverse);
      t.bone.quaternion.copy(t.rest).slerp(t.offset.premultiply(t.rest), t.weight);
    }
  });
  return null;
}

// Only the 2 characters load Walking.fbx and Idle.fbx (static furniture never touches FBX)
function CharacterPerformer({ scene, name, storyRef, moves, preview, typing, scrolling, seated }) {
  const walk = useFBX("/animations/Walking.fbx").animations[0];
  const clip = useFBX("/animations/Idle.fbx").animations[0];
  return (
    <Performer walk={walk} preview={preview} clip={clip} scene={scene} name={name} storyRef={storyRef} moves={moves}>
      <primitive object={scene} />
      {name === "BrotherCharacter" && <Scroll scene={scene} scrolling={scrolling} paused={!seated} />}
      {typing && seated && name === "MainCharacter" && (
        <Suspense fallback={null}><Typing scene={scene} /></Suspense>
      )}
    </Performer>
  );
}

export const RoomPart = memo(function RoomPart({ name, data, active, select, change, mode, lights, typing, scrolling, storyRef, moves, seated, preview, boardOwner, inBoard, onOpenBoard, onSwitchOwner }) {
  const {scene} = useGLTF("/models/room/" + name + ".glb");
  const group = useRef();
  const invalidate = useThree(state => state.invalidate);
  const {center, negCenter, materials, lamps} = useMemo(() => {
    prepareDetails(scene,name);
    const materials = new Map(), lamps = [];
    scene.traverse(o => {
      if (o.isLight) lamps.push(o);
      if (!o.isMesh) return;
      o.castShadow = name !== "RoomLayout";
      o.receiveShadow = true;
      if (CHARACTER_PARTS.has(name)) {
        // Prevent SkinnedMesh bind-pose frustum culling from hiding the face/body when zoomed in
        o.frustumCulled = false;
      }
      const m = o.material;
      if (name === "Whiteboard" && m.name === "Electric blue LED") {
        o.visible = false;
      }
      if (m.name === "Worn dark brown timber") m.color.setRGB(.17,.105,.058);
      if (m.name === "Aged dusty pink plaster") m.color.setRGB(.60,.37,.34);
      if (!materials.has(m)) materials.set(m, {color:m.color.clone(), glow:m.emissiveIntensity});
    });
    const center = new Box3().setFromObject(scene).getCenter(new Vector3());
    return {center,negCenter:center.clone().negate(),materials,lamps};
  }, [scene,name]);
  useEffect(() => {
    for (const [m, base] of materials) {
      m.color.copy(base.color).multiply(new Color(data.tint || "#ffffff"));
      const channel = name === "BlueLED" ? "blue" : name === "YellowLED" ? "gold" : name === "TubeLight" ? "tube" : null;
      m.emissiveIntensity = channel ? (lights.on && lights[channel] ? Math.max(base.glow, channel === "gold" ? 18 : 10) * lights.power : 0) : Math.min(base.glow, 1.2);
    }
    for (const lamp of lamps) {
      const channel = /blue/i.test(lamp.name) ? "blue" : /tube/i.test(lamp.name) ? "tube" : "gold";
      const bounce=lamp.name.match(/warm.*bounce.*([0-4])$/i);
      if(bounce){
        const [x,z]=[[.94,-1.15],[1.29,-1.15],[1.64,-1.15],[1.66,-.97],[1.66,-.32]][+bounce[1]];
        lamp.position.set(x,.87,z);
      }
      if(/corner.*flower/i.test(lamp.name))lamp.position.x=1.54;
      if(/blue.*bounce.*2$/i.test(lamp.name))lamp.position.x=-.56;
      lamp.visible = lights.on && lights[channel] && !/fill|key|overhead/i.test(lamp.name);
      lamp.distance = channel === "tube" ? 4 : 1.1;
      lamp.decay = 2;
      lamp.intensity = (channel === "tube" ? 2.1 : channel === "gold" ? 1.85 : 1.5) * lights.power;
    }
    invalidate();
  }, [materials,lamps,data.tint,lights,name,invalidate]);

  const position = data.position || center.toArray();
  const isCharacter = CHARACTER_PARTS.has(name);
  const isAnimatedProp = ANIMATED_PROPS.has(name);

  let inner;
  if (isCharacter) {
    inner = (
      <Suspense fallback={null}>
        <CharacterPerformer
          scene={scene}
          name={name}
          storyRef={storyRef}
          moves={moves}
          preview={preview}
          typing={typing}
          scrolling={scrolling}
          seated={seated}
        />
      </Suspense>
    );
  } else if (isAnimatedProp) {
    inner = (
      <Performer walk={null} preview={null} clip={null} scene={scene} name={name} storyRef={storyRef} moves={null}>
        <primitive object={scene} />
        {scrolling && name === "Tablet" && <Scroll scene={scene} scrolling={scrolling} paused={!seated} />}
      </Performer>
    );
  } else {
    // Pure static room part: zero FBX, zero useFrame overhead!
    inner = (
      <>
        <primitive object={scene} />
        {name === "Whiteboard" && (
          <NoticeBoardPlane owner={boardOwner} lights={lights} inBoard={inBoard} onOpenBoard={onOpenBoard} onSwitchOwner={onSwitchOwner} />
        )}
      </>
    );
  }

  return <>
    <group ref={group} position={position} rotation={data.rotation || [0,0,0]} scale={data.scale || [1,1,1]}
      visible={!data.hidden} onClick={event => {
        if (event.delta > 4) return;
        event.stopPropagation();
        select(name);
      }}>
      <group position={negCenter}>
        {inner}
      </group>
    </group>
    {active && !data.hidden && <TransformControls object={group} mode={mode} size={.68}
      onMouseUp={() => {
        const obj = group.current;
        change(name, {position:obj.position.toArray(), rotation:obj.rotation.toArray().slice(0,3), scale:obj.scale.toArray()});
      }}/>}
  </>;
});
