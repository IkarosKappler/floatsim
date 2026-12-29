/**
 * Creates the HUD data and updates it from the submarine's state once per frame.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */

import * as THREE from "three";
import { HUDData } from "../interfaces";
import { Params } from "../../utils/Params";
import { SubmarineControls } from "../SubmarineControls";

export class HudDataProvider {
  readonly hudData: HUDData;
  private readonly camera: THREE.Camera;
  private readonly controls: SubmarineControls;
  private readonly getGroundDepthAt: (x: number, z: number) => number;

  // Temp objects (avoid allocations per frame)
  private readonly tmpDirection = new THREE.Vector3();
  private readonly tmpHorizontal = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();

  constructor(
    params: Params,
    camera: THREE.Camera,
    controls: SubmarineControls,
    getGroundDepthAt: (x: number, z: number) => number
  ) {
    this.camera = camera;
    this.controls = controls;
    this.getGroundDepthAt = getGroundDepthAt;
    this.hudData = {
      depth: camera.position.y,
      groundDepth: 0.0,
      shipRotation: { upAngle: 0.0, rollAngle: 0.0 },
      speed: {
        current: 0.0,
        set: 0.0,
        min: controls.params.minSetSpeed,
        max: controls.params.maxSetSpeed
      },
      pressure: 0.0,
      temperature: 0.0,
      isThermometerDamaged: false,
      batteryCharge: params.getNumber("batteryCharge", 0.75),
      isBatteryDamaged: params.getBoolean("isBatteryDamaged", false),
      isDockingPossible: false,
      isRadiationDanger: params.getBoolean("isRadiationDanger", false),
      isCorrosionDanger: params.getBoolean("isCorrosionDanger", false)
    };
  }

  /** Update all values that are derived from the submarine's state. */
  update() {
    const data = this.hudData;
    const position = this.camera.position;
    data.shipRotation.upAngle = this.getShipVerticalInclination();
    data.shipRotation.rollAngle = this.getShipRollInclination();
    data.speed.current = this.controls.currentSpeed;
    data.speed.set = this.controls.setSpeed;
    data.depth = position.y;
    data.groundDepth = this.getGroundDepthAt(position.x, position.z) - data.depth;
    data.pressure = data.depth < 0 ? 1.0 + -0.0981 * data.depth : 0.9998; // Fake some nice overair pressure
    data.temperature = data.depth < 0 ? 4.0 - Math.exp(data.depth / 1000) : 32.0; // Degrees
  }

  /**
   * Get the up/down inclination (pitch) of the ship in radians. Positive means nose up.
   */
  getShipVerticalInclination(): number {
    this.camera.getWorldDirection(this.tmpDirection);
    this.tmpHorizontal.set(this.tmpDirection.x, 0, this.tmpDirection.z);
    const angle = this.tmpDirection.angleTo(this.tmpHorizontal);
    return this.tmpDirection.y < 0 ? -angle : angle;
  }

  /**
   * Get the left/right inclination (bank) of the ship in radians.
   * Measured as the angle between the camera's local right axis and the horizontal plane.
   * Positive means the right side is up.
   */
  getShipRollInclination(): number {
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    return Math.asin(THREE.MathUtils.clamp(this.tmpRight.y, -1.0, 1.0));
  }
}
