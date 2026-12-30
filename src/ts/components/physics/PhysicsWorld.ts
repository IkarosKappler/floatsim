/**
 * Collision detection with Rapier (https://rapier.rs).
 *
 * Rapier is only used for collisions; the motion itself (thrust, drag, buoyancy) is
 * still simulated by SubmarineBody. There is no gravity in the Rapier world.
 *
 *  - Each terrain tile becomes a heightfield collider.
 *  - Loaded models become static triangle mesh colliders (built from their world space geometry).
 *  - A submarine is a ball on a kinematic rigid body, moved with Rapier's character controller
 *    (see KinematicMover): the movement stops at obstacles and slides along them.
 *    Other (moving) submarines can later be added the same way; movers collide with each other.
 *
 * Rapier is a WebAssembly module: create the world with the async `PhysicsWorld.create()`.
 * It is loaded on demand (webpack puts it into a separate chunk plus a .wasm file), so
 * only types are imported statically here.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import type * as RapierModule from "@dimforge/rapier3d";
import type { Collider, KinematicCharacterController, RigidBody, World } from "@dimforge/rapier3d";
import * as THREE from "three";
import { PerlinTerrain } from "../environment/PerlinTerrain";
import { SubmarineCollision } from "../submarine/SubmarineBody";

/** The Rapier module, set by PhysicsWorld.create(). */
let RAPIER: typeof RapierModule;

export class PhysicsWorld {
  readonly world: World;
  private readonly terrainColliders: Map<PerlinTerrain, Collider> = new Map();
  private readonly objectColliders: Map<THREE.Object3D, Collider> = new Map();

  private constructor() {
    this.world = new RAPIER.World({ x: 0.0, y: 0.0, z: 0.0 });
  }

  /** Load the Rapier WebAssembly module and create an empty world. */
  static async create(): Promise<PhysicsWorld> {
    RAPIER ??= await import(/* webpackChunkName: "rapier" */ "@dimforge/rapier3d");
    return new PhysicsWorld();
  }

  /**
   * Add a heightfield collider matching the terrain tile's mesh.
   */
  addTerrain(terrain: PerlinTerrain) {
    if (this.terrainColliders.has(terrain)) {
      return;
    }
    const heightMap = terrain.heightMap;
    const cols = heightMap.widthSegments; // along x
    const rows = heightMap.depthSegments; // along z
    // The height map is stored row by row (index = z * cols + x); Rapier expects a
    // column-major matrix with rows along z and columns along x (index = z + x * rows).
    const heights = new Float32Array(rows * cols);
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        heights[z + x * rows] = terrain.mapValueToHeight(heightMap.data[z * cols + x]);
      }
    }
    const position = terrain.mesh.position;
    // The heightfield is centered at its origin and spans `scale` (like the PlaneGeometry of the mesh).
    const desc = RAPIER.ColliderDesc.heightfield(rows - 1, cols - 1, heights, {
      x: terrain.worldSize.width,
      y: 1.0,
      z: terrain.worldSize.depth
    }).setTranslation(position.x, position.y, position.z);
    this.terrainColliders.set(terrain, this.world.createCollider(desc));
  }

  /**
   * Add a static triangle mesh collider for the object (all its meshes, in world space).
   * Call it after the object got its final position, rotation and scale.
   */
  addStaticObject(object: THREE.Object3D) {
    if (this.objectColliders.has(object)) {
      return;
    }
    object.updateMatrixWorld(true);
    const vertices: Array<number> = [];
    const indices: Array<number> = [];
    const vertex = new THREE.Vector3();
    object.traverse((child: THREE.Object3D) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) {
        return;
      }
      const positionAttribute = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      if (!positionAttribute) {
        return;
      }
      const base = vertices.length / 3;
      for (let i = 0; i < positionAttribute.count; i++) {
        vertex.fromBufferAttribute(positionAttribute, i).applyMatrix4(mesh.matrixWorld);
        vertices.push(vertex.x, vertex.y, vertex.z);
      }
      const index = mesh.geometry.getIndex();
      if (index) {
        for (let i = 0; i < index.count; i++) {
          indices.push(base + index.getX(i));
        }
      } else {
        for (let i = 0; i < positionAttribute.count; i++) {
          indices.push(base + i);
        }
      }
    });
    if (indices.length < 3) {
      console.warn("[PhysicsWorld] Object has no triangles, no collider added.", object.name);
      return;
    }
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(indices));
    this.objectColliders.set(object, this.world.createCollider(desc));
  }

  /**
   * Create a mover for a submarine: a ball of the given radius on a kinematic body.
   */
  createMover(radius: number, position: THREE.Vector3): KinematicMover {
    return new KinematicMover(this.world, radius, position);
  }

  /** Apply the movers' new positions. Call once per frame, after all movers were moved. */
  step() {
    this.world.step();
  }
}

/**
 * Moves a ball shaped kinematic body: the movement stops at obstacles (with a small
 * gap) and slides along them. Implements SubmarineCollision for SubmarineBody.
 */
export class KinematicMover implements SubmarineCollision {
  readonly radius: number;
  private readonly world: World;
  private readonly body: RigidBody;
  private readonly collider: Collider;
  private readonly controller: KinematicCharacterController;

  constructor(world: World, radius: number, position: THREE.Vector3) {
    this.world = world;
    this.radius = radius;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z)
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.ball(radius), this.body);
    // The gap kept between the ball and obstacles.
    this.controller = world.createCharacterController(0.05);
    this.controller.setSlideEnabled(true);
    // A submarine floats: no walking logic (no slope limits, no stepping, no snapping to the ground).
    this.controller.setMaxSlopeClimbAngle(Math.PI);
    this.controller.setMinSlopeSlideAngle(Math.PI);
    this.controller.disableAutostep();
    this.controller.disableSnapToGround();
  }

  /**
   * Compute how far the ball can move from `from` by `desired`; writes the reached position to `target`.
   * @returns true if an obstacle was hit.
   */
  move(from: THREE.Vector3, desired: THREE.Vector3, target: THREE.Vector3): boolean {
    const current = this.body.translation();
    if ((current.x - from.x) ** 2 + (current.y - from.y) ** 2 + (current.z - from.z) ** 2 > 1e-6) {
      // The position was changed from outside (e.g. SubmarineBody.setPose): teleport.
      this.teleport(from);
    }
    this.controller.computeColliderMovement(this.collider, desired);
    const movement = this.controller.computedMovement();
    target.set(from.x + movement.x, from.y + movement.y, from.z + movement.z);
    this.body.setNextKinematicTranslation(target);
    return this.controller.numComputedCollisions() > 0;
  }

  teleport(position: THREE.Vector3) {
    this.body.setTranslation(position, true);
    // Colliders follow their body only on the next step; queries need the new position now.
    this.collider.setTranslation(position);
  }

  dispose() {
    this.world.removeCharacterController(this.controller);
    this.world.removeRigidBody(this.body);
  }
}
