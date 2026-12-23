import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { installShoeShader } from './leatherShader';
import { FLOOR_Y } from './studio';
import type { Thread } from './thread';
import type { ShoeModel } from './types';

/** Every shoe is brought to this length, so light, camera and leather grain fit all models. */
const LENGTH = 2.2;
/** The sole stands this little above the floor: level with it, sole and shadow would flicker. */
const OVER_FLOOR = 0.008517;

export interface LoadedShoe {
  /** The whole shoe, placed on the stage. */
  root: THREE.Group;
  /** Inside `root`: turned and lifted to stand on a sole of other heights. */
  tilt: THREE.Group;
  /** `own`: the object's look as delivered, a material for each part; `seam`: the object is the part's thread */
  meshes: { mesh: THREE.Mesh; part: string | null; own: THREE.Material; seam: boolean }[];
  /** The look as delivered: the first object's (the faint sole wears it). */
  ownMaterial: THREE.Material;
  textures: THREE.Texture[];
  /** The delivered shoe's bounds on the stage. */
  box: THREE.Box3;
}

/**
 * Files packed with Draco (instead of meshopt) are read as they come: they are never packed again. The decoder
 * (public/vendor/draco, from three) is fetched only for such a file and decodes in a worker.
 */
let draco: DRACOLoader | null = null;
export const dracoLoader = () => (draco ??= new DRACOLoader().setDecoderPath('/vendor/draco/').setDecoderConfig({ type: 'wasm' }));

/** Downloads the model, reporting its progress (0–1). */
async function download(
  { url, bytes }: ShoeModel,
  signal: AbortSignal,
  onProgress: (share: number) => void
): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`3D model: ${response.status}`);
  if (!response.body) return response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(Math.min(1, loaded / bytes));
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out.buffer;
}

/**
 * A remesh left in the file next to its original („Mesh_0003“ and „Mesh_0003_Remeshed“ on the same spot): both
 * surfaces fight for the same pixels and the shoe shows a grainy crack. The file stays as the 3D designer made it;
 * only one of the two is shown – the one the model's parts name, else the original.
 */
function dropRemeshedTwins(root: THREE.Object3D, partOf: Map<string, string>) {
  const byName = new Map<string, THREE.Mesh>();
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) byName.set(object.name, object as THREE.Mesh);
  });
  for (const [name, remeshed] of byName) {
    const base = name.match(/^(.+?)[_ .-]?remeshed(?:[_ .]?\d+)?$/i)?.[1];
    const original = base ? byName.get(base) : undefined;
    if (!original) continue;
    const a = new THREE.Box3().setFromObject(original);
    const b = new THREE.Box3().setFromObject(remeshed);
    // (the same spot: corners within 2 % of its size)
    const tolerance = a.getSize(new THREE.Vector3()).length() * 0.02;
    if (a.min.distanceTo(b.min) > tolerance || a.max.distanceTo(b.max) > tolerance) continue;
    const drop = partOf.has(name) && !partOf.has(original.name) ? original : remeshed;
    drop.removeFromParent();
    drop.geometry.dispose();
  }
}

/** A copy lies on a part when every point of it is this near to the part's points (share of the shoe's length). */
const ON_PART = 0.003;

/**
 * A leftover copy of a piece of a part, lying flat on it (Bergamo: „Mesh_0003“ on the Vorderblatt, from a remesh):
 * it belongs to no part, so it keeps the delivered look while the part wears the leather picked, and both surfaces
 * fight for the same pixels – a grainy crack, with the line of the picked part drawn round it. Such an object is
 * not shown; the part lies whole under it. Only one in the material of the part it lies on: a logo has its own.
 */
function dropCopiesOnParts(root: THREE.Object3D, partOf: Map<string, string>) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
  });
  const reach = LENGTH * ON_PART;
  const pointsOf = (mesh: THREE.Mesh) => {
    const position = mesh.geometry.getAttribute('position');
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    return points;
  };
  const materialOf = (mesh: THREE.Mesh) => [mesh.material].flat()[0]?.name ?? '';
  const cell = (p: THREE.Vector3) => `${Math.floor(p.x / reach)},${Math.floor(p.y / reach)},${Math.floor(p.z / reach)}`;
  const grids = new Map<THREE.Mesh, Map<string, THREE.Vector3[]>>();
  const gridOf = (mesh: THREE.Mesh) => {
    let grid = grids.get(mesh);
    if (!grid) {
      grid = new Map();
      for (const p of pointsOf(mesh)) {
        const key = cell(p);
        const list = grid.get(key);
        if (list) list.push(p);
        else grid.set(key, [p]);
      }
      grids.set(mesh, grid);
    }
    return grid;
  };
  const near = (grid: Map<string, THREE.Vector3[]>, p: THREE.Vector3) => {
    const [x, y, z] = [p.x, p.y, p.z].map((v) => Math.floor(v / reach));
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (let k = z - 1; k <= z + 1; k++) if (grid.get(`${i},${j},${k}`)?.some((q) => q.distanceTo(p) <= reach)) return true;
    return false;
  };

  const parts = meshes.filter((mesh) => partOf.has(mesh.name));
  for (const loose of meshes) {
    if (partOf.has(loose.name)) continue;
    const box = new THREE.Box3().setFromObject(loose);
    const under = parts.find(
      (part) =>
        materialOf(part) === materialOf(loose) && new THREE.Box3().setFromObject(part).expandByScalar(reach).containsBox(box)
    );
    if (!under) continue;
    const grid = gridOf(under);
    if (!pointsOf(loose).every((p) => near(grid, p))) continue;
    loose.removeFromParent();
    loose.geometry.dispose();
  }
}

export async function loadShoe(
  shoe: ShoeModel,
  thread: Thread,
  signal: AbortSignal,
  onProgress: (share: number) => void
): Promise<LoadedShoe> {
  const file = await download(shoe, signal, onProgress);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(dracoLoader()).parseAsync(file, '');

  const partOf = new Map<string, string>();
  for (const [part, names] of Object.entries(shoe.meshes)) for (const name of names) partOf.set(name, part);
  // (a tap on the thread means the part it is sewn into)
  const seams = new Set<string>();
  for (const [part, names] of Object.entries(shoe.seams ?? {})) {
    for (const name of names) {
      partOf.set(name, part);
      seams.add(name);
    }
  }

  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const placed = new THREE.Group();
  tilt.add(placed);
  placed.add(...gltf.scene.children);

  let box = new THREE.Box3().setFromObject(root);
  // (a file with the shoe's length along z, GARMISCH: shown turned to lie along x, as views and sole expect)
  if (box.max.z - box.min.z > box.max.x - box.min.x) {
    placed.rotation.y = Math.PI / 2;
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const scale = LENGTH / Math.max(size.x, size.y, size.z);
  root.scale.setScalar(scale);
  root.position.set(-center.x * scale, FLOOR_Y + OVER_FLOOR - box.min.y * scale, -center.z * scale);
  root.updateMatrixWorld(true);
  dropRemeshedTwins(root, partOf);
  dropCopiesOnParts(root, partOf);

  const meshes: LoadedShoe['meshes'] = [];
  const textures = new Set<THREE.Texture>();
  let ownMaterial: THREE.Material | null = null;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const { geometry } = mesh;
    if (!geometry.hasAttribute('_ao')) {
      // no shade in the file: evenly lit
      const open = new Uint8Array(geometry.getAttribute('position').count).fill(255);
      geometry.setAttribute('_ao', new THREE.BufferAttribute(open, 1, true));
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // the object's delivered look finished as the model asks (its own copy: other objects may share the material)
    const finish = shoe.own?.[mesh.name];
    if (finish && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const own = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (finish.roughness !== undefined) {
        own.roughnessMap = null;
        own.roughness = finish.roughness;
      }
      if (finish.metalness !== undefined) {
        own.metalnessMap = null;
        own.metalness = finish.metalness;
      }
      if (finish.noNormalMap) own.normalMap = null;
      if (finish.color) {
        own.map = null;
        own.color.set(finish.color);
      } else if (finish.brightness !== undefined) own.color.multiplyScalar(finish.brightness);
      mesh.material = own;
    }
    const material = mesh.material as THREE.MeshStandardMaterial;
    meshes.push({ mesh, part: partOf.get(mesh.name) ?? null, own: material, seam: seams.has(mesh.name) });
    ownMaterial ??= material;
    for (const map of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap]) {
      if (map) textures.add(map);
    }
  });
  if (!ownMaterial) throw new Error('3D model: no meshes');
  // Every delivered material gets the shade and the stitches. Most files share one material between all objects: a
  // part with stitches gets a copy, for a thread of its own (the pictures stay shared).
  const sewn = new Map<string, THREE.Material>();
  for (const entry of meshes) {
    const spool = entry.seam ? '' : thread.key(entry.part);
    const key = `${entry.own.uuid}|${spool}`;
    let own = sewn.get(key);
    if (!own) {
      own = spool ? entry.own.clone() : entry.own;
      installShoeShader(own, thread.of(entry.seam ? null : entry.part));
      sewn.set(key, own);
    }
    entry.own = own;
    entry.mesh.material = own;
  }
  ownMaterial = meshes[0].own;

  return { root, tilt, meshes, ownMaterial, textures: [...textures], box: new THREE.Box3().setFromObject(root) };
}
