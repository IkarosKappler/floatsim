/**
 * Creates the HUD data and updates it from the submarine's state once per frame.
 * Position and inclination are read from the visible hull pose (what the player sees).
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */

import * as THREE from "three";
import { HUDData } from "../interfaces";
import { Params } from "../../utils/Params";
import { SubmarineBody } from "../submarine/SubmarineBody";

export class HudDataProvider {
  readonly hudData: HUDData;
  private readonly submarine: SubmarineBody;
  private readonly getGroundDepthAt: (x: number, z: number) => number;

  // Temp objects (avoid allocations per frame)
  private readonly tmpDirection = new THREE.Vector3();
  private readonly tmpHorizontal = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();

  constructor(
    params: Params,
    submarine: SubmarineBody,
    getGroundDepthAt: (x: number, z: number) => number
  ) {
    this.submarine = submarine;
    this.getGroundDepthAt = getGroundDepthAt;
    this.hudData = {
      depth: submarine.hull.position.y,
      groundDepth: 0.0,
      shipRotation: { upAngle: 0.0, rollAngle: 0.0 },
      speed: {
        current: 0.0,
        set: 0.0,
        min: submarine.params.minSetSpeed,
        max: submarine.params.maxSetSpeed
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
    const position = this.submarine.hull.position;
    data.shipRotation.upAngle = this.getShipVerticalInclination();
    data.shipRotation.rollAngle = this.getShipRollInclination();
    data.speed.current = this.submarine.currentSpeed;
    data.speed.set = this.submarine.setSpeed;
    data.depth = position.y;
    data.groundDepth = this.getGroundDepthAt(position.x, position.z) - data.depth;
    data.pressure = data.depth < 0 ? 1.0 + -0.0981 * data.depth : 0.9998; // Fake some nice overair pressure
    data.temperature = data.depth < 0 ? 4.0 - Math.exp(data.depth / 1000) : 32.0; // Degrees
  }

  /**
   * Get the up/down inclination (pitch) of the ship in radians. Positive means nose up.
   */
  getShipVerticalInclination(): number {
    this.tmpDirection.set(0, 0, -1).applyQuaternion(this.submarine.hull.quaternion);
    this.tmpHorizontal.set(this.tmpDirection.x, 0, this.tmpDirection.z);
    const angle = this.tmpDirection.angleTo(this.tmpHorizontal);
    return this.tmpDirection.y < 0 ? -angle : angle;
  }

  /**
   * Get the left/right inclination (bank) of the ship in radians.
   * Measured as the angle between the hull's local right axis and the horizontal plane.
   * Positive means the right side is up.
   */
  getShipRollInclination(): number {
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.submarine.hull.quaternion);
    return Math.asin(THREE.MathUtils.clamp(this.tmpRight.y, -1.0, 1.0));
  }
}
