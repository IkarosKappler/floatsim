/**
 * A computer controlled submarine: a SubmarineBody driven by a PatrolController,
 * with a simple procedural mesh attached to the body's hull.
 *
 * It collides like the player's boat (a ball collider moved by Rapier, see
 * PhysicsWorld.createMover); the movers of all submarines also collide with each other.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import * as THREE from "three";
import { SubmarineBody, SubmarineParams } from "./SubmarineBody";
import { PatrolController, PatrolControllerParams } from "./PatrolController";
import { PhysicsWorld } from "../physics/PhysicsWorld";

export interface NpcSubmarineOptions {
  /** Start position. The boat starts heading towards the first waypoint. */
  position: THREE.Vector3;
  waypoints: Array<THREE.Vector3>;
  color?: THREE.ColorRepresentation;
  bodyParams?: Partial<SubmarineParams>;
  patrolParams?: Partial<PatrolControllerParams>;
  /** Optional: returns the ground height at (x,z) or -Infinity if unknown. */
  getGroundHeight?: (x: number, z: number) => number;
}

export class NpcSubmarine {
  readonly body: SubmarineBody;
  readonly controller: PatrolController;
  /** The visible model (a child of body.hull). */
  readonly mesh: THREE.Group;

  constructor(scene: THREE.Scene, options: NpcSubmarineOptions) {
    this.body = new SubmarineBody({
      collisionRadius: 3.5,
      // A bit less agile than the player's boat
      maxYawAccel: 1.0,
      ...(options.bodyParams || {})
    });
    this.body.setPose(options.position, options.waypoints[0] ?? options.position.clone().add(new THREE.Vector3(0, 0, -1)));
    this.controller = new PatrolController(this.body, options.waypoints, options.patrolParams);
    this.controller.getGroundHeight = options.getGroundHeight ?? null;

    this.mesh = NpcSubmarine.makeMesh(new THREE.Color(options.color ?? 0xd8a020));
    this.body.hull.add(this.mesh);
    scene.add(this.body.hull);
  }

  /** Give the boat its collider (Rapier loads asynchronously; until then it moves freely). */
  attachPhysics(physics: PhysicsWorld) {
    this.body.collision = physics.createMover(this.body.params.collisionRadius, this.body.position);
  }

  /** Call once per frame, before PhysicsWorld.step(). */
  update(deltaTime: number) {
    this.body.update(deltaTime, this.controller.update());
  }

  /**
   * A small research submarine, nose along -Z (the body's forward direction), about 8 units long.
   */
  private static makeMesh(color: THREE.Color): THREE.Group {
    const group = new THREE.Group();
    group.name = "npc-submarine";
    const hullMaterial = new THREE.MeshPhongMaterial({ color, shininess: 40 });
    const darkMaterial = new THREE.MeshPhongMaterial({ color: 0x303840 });
    const glassMaterial = new THREE.MeshPhongMaterial({ color: 0x80d0ff, emissive: 0x204060, transparent: true, opacity: 0.8 });
    const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });

    // Hull: a capsule lying along the z axis
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 5.0, 8, 16), hullMaterial);
    hull.rotation.x = Math.PI / 2;
    group.add(hull);

    // Viewport dome at the nose
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), glassMaterial);
    dome.position.set(0, 0.25, -3.35);
    group.add(dome);

    // Conning tower
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 2.0), hullMaterial);
    tower.position.set(0, 1.6, -0.4);
    group.add(tower);

    // Tail: vertical and horizontal fins plus a propeller hub
    const verticalFin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 1.2), darkMaterial);
    verticalFin.position.set(0, 0, 3.6);
    group.add(verticalFin);
    const horizontalFin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.15, 1.0), darkMaterial);
    horizontalFin.position.set(0, 0, 3.6);
    group.add(horizontalFin);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 0.6, 12), darkMaterial);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0, 4.4);
    group.add(hub);

    // Two headlamps (unlit, so they are visible in the dark)
    for (const x of [-0.9, 0.9]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lampMaterial);
      lamp.position.set(x, -0.5, -3.3);
      group.add(lamp);
    }
    return group;
  }
}
