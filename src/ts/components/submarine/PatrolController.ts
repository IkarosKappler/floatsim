/**
 * A simple AI controller for a SubmarineBody: patrols a loop of waypoints.
 *
 * It produces the same SubmarineCommands as the player's SubmarineController:
 *  - steers (rudder) towards the current waypoint,
 *  - slows down for sharp turns,
 *  - holds the waypoint's depth with the ballast, but never less than `minAltitude`
 *    above the ground.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import * as THREE from "three";
import { SubmarineBody, SubmarineCommands, makeIdleCommands } from "./SubmarineBody";

export interface PatrolControllerParams {
  /** The waypoint counts as reached within this horizontal distance. */
  arriveDistance: number;
  /** Set speed when heading straight towards the waypoint. */
  cruiseSpeed: number;
  /** Set speed during sharp turns. */
  turnSpeed: number;
  /** Minimum height above the ground. */
  minAltitude: number;
}

export class PatrolController {
  readonly body: SubmarineBody;
  readonly waypoints: Array<THREE.Vector3>;
  readonly params: PatrolControllerParams;
  /** Optional: returns the ground height at (x,z) or -Infinity if unknown. */
  getGroundHeight: ((x: number, z: number) => number) | null = null;

  private currentIndex: number = 0;
  private readonly commands: SubmarineCommands = makeIdleCommands();

  constructor(body: SubmarineBody, waypoints: Array<THREE.Vector3>, params?: Partial<PatrolControllerParams>) {
    this.body = body;
    this.waypoints = waypoints;
    this.params = {
      arriveDistance: 15.0,
      cruiseSpeed: 4,
      turnSpeed: 2,
      minAltitude: 8.0,
      ...(params || {})
    };
  }

  /** The waypoint the boat is heading to. */
  get currentWaypoint(): THREE.Vector3 {
    return this.waypoints[this.currentIndex];
  }

  /** The commands for this step. The returned object is reused; don't keep it. */
  update(): SubmarineCommands {
    const c = this.commands;
    const body = this.body;
    const position = body.position;
    if (this.waypoints.length === 0) {
      body.setSpeed = 0;
      c.turn = 0;
      c.ballast = 0;
      return c;
    }

    let target = this.currentWaypoint;
    const distance = Math.hypot(target.x - position.x, target.z - position.z);
    if (distance < this.params.arriveDistance) {
      this.currentIndex = (this.currentIndex + 1) % this.waypoints.length;
      target = this.currentWaypoint;
    }

    // Heading: the boat looks along -Z rotated by yaw, i.e. (-sin(yaw), 0, -cos(yaw)).
    const desiredYaw = Math.atan2(-(target.x - position.x), -(target.z - position.z));
    const yawError = Math.atan2(Math.sin(desiredYaw - body.yaw), Math.cos(desiredYaw - body.yaw)); // [-PI..PI]
    c.turn = THREE.MathUtils.clamp(yawError * 1.5, -1, 1); // positive = left = increasing yaw
    body.setSpeed = Math.abs(yawError) > Math.PI / 4 ? this.params.turnSpeed : this.params.cruiseSpeed;

    // Depth: proportional control with some damping on the vertical speed
    let desiredY = target.y;
    const ground = this.getGroundHeight ? this.getGroundHeight(position.x, position.z) : Number.NEGATIVE_INFINITY;
    if (isFinite(ground)) {
      desiredY = Math.max(desiredY, ground + this.params.minAltitude);
    }
    c.ballast = THREE.MathUtils.clamp((desiredY - position.y) * 0.1 - body.velocity.y * 0.5, -1, 1);

    c.strafe = 0;
    c.pitch = 0;
    c.boost = false;
    c.yawImpulse = 0;
    c.pitchImpulse = 0;
    return c;
  }
}
