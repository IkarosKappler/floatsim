/**
 * Puts a camera at the visible pose of a submarine (first person view).
 *
 * The camera follows `target` (usually SubmarineBody.hull), shifted by `offset`
 * in the target's local frame. With the default offset (0,0,0) the camera sits in
 * the boat's center, which is how the cockpit view works. A chase view would use
 * an offset behind and above the boat, e.g. (0, 4, 20).
 *
 * Call update() after the body was updated and before rendering.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import * as THREE from "three";

export class SubmarineCameraRig {
  readonly camera: THREE.Camera;
  readonly target: THREE.Object3D;
  /** Camera position in the target's local frame. */
  readonly offset: THREE.Vector3;

  constructor(camera: THREE.Camera, target: THREE.Object3D, offset?: THREE.Vector3) {
    this.camera = camera;
    this.target = target;
    this.offset = offset ? offset.clone() : new THREE.Vector3();
  }

  update() {
    const target = this.target;
    this.camera.position.copy(this.offset).applyQuaternion(target.quaternion).add(target.position);
    this.camera.quaternion.copy(target.quaternion);
  }
}
