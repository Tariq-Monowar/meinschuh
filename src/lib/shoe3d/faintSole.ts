import * as THREE from 'three';
import { installShoeShader } from './leatherShader';

const OPACITY = 0.28;

/**
 * The delivered sole, faint: only the shaft is ordered. Its nearest surface goes into the depth buffer first,
 * so neither its inside nor its far side shines through.
 */
export class FaintSole {
  readonly look: THREE.Material;
  private readonly nearest: THREE.Material;
  private readonly first: THREE.Mesh[];

  constructor(
    private readonly meshes: THREE.Mesh[],
    private readonly own: THREE.Material
  ) {
    const faint = (colorWrite: boolean) => {
      const material = Object.assign(own.clone(), { transparent: true, opacity: OPACITY, colorWrite });
      installShoeShader(material);
      return material;
    };
    this.look = faint(true);
    this.nearest = faint(false);
    this.first = meshes.map((mesh) => {
      const copy = new THREE.Mesh(mesh.geometry, this.nearest);
      copy.renderOrder = 1;
      copy.visible = false;
      mesh.add(copy);
      copy.updateMatrixWorld(true);
      return copy;
    });
  }

  show(on: boolean) {
    this.first.forEach((copy) => (copy.visible = on));
    for (const mesh of this.meshes) {
      mesh.material = on ? this.look : this.own;
      mesh.renderOrder = on ? 2 : 0;
    }
  }

  dispose() {
    this.look.dispose();
    this.nearest.dispose();
  }
}
