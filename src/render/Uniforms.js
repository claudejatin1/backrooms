// Uniform objects shared by every material in the game.
import * as THREE from 'three';
const v4 = () => new THREE.Vector4(0, -50, 0, 1);
const px = new THREE.DataTexture(new Uint8Array([255, 0, 0, 0]), 1, 1); px.needsUpdate = true;
export const blankTex = px;
export const G = {
  uLG: { value: px }, uLD: { value: px }, uLS: { value: new THREE.Vector4(1, 1, 1, 1) },
  uAmb: { value: new THREE.Color(0.01, 0.01, 0.01) },
  uBounce: { value: new THREE.Color(0.5, 0.45, 0.3) },
  uTime: { value: 0 }, uFogD: { value: 0.03 }, uFogC: { value: new THREE.Color(0, 0, 0) },
  uDecal: { value: px }, uNoise: { value: px }, uGrime: { value: new THREE.Vector4(1, 1, 1, 0) },
  uDynP: { value: [v4(), v4(), v4(), v4()] }, uDynC: { value: [0, 0, 0, 0].map(() => new THREE.Color(0, 0, 0)) },
  uWater: { value: -10 }, uSan: { value: 0 }
};
