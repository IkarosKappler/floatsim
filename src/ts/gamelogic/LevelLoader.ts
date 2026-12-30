/**
 * Loads and places the content of the level: models, nav buoys, nav points, the geometer
 * and the story chapter.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */

import * as THREE from "three";
import { PerlinTerrain } from "../components/environment/PerlinTerrain";
import { GameWorld } from "../components/GameWorld";
import { SceneContainer } from "../components/SceneContainer";
import { Navpoint } from "../components/interfaces";
import { Params } from "../utils/Params";
import { numToChar } from "../utils/Helpers";
import { ObjFileHandler } from "../io/ObjFileHandler";
import { ColladaFileHandler } from "../io/ColladaFileHandler";
import { FbxFileHandler } from "../io/FbxFileHandler";
import { MediaStorage } from "../io/MediaStorage";
import { Chapter00 } from "./chapters/Chatper00";
import { NpcSubmarine } from "../components/submarine/NpcSubmarine";

interface ModelPlacement {
  navpointId: string;
  label: string;
  targetBounds: { width: number; depth: number; height: number };
  targetPosition: { x: number; y: number; z: number };
}

export class LevelLoader {
  private readonly sceneContainer: SceneContainer;
  private readonly world: GameWorld;
  private readonly terrain: PerlinTerrain;
  /** The position of the first nav buoy (the camera looks at it initially). */
  readonly targetPositionA: THREE.Vector3;

  private static readonly BUOY_BASE_PATH = "resources/meshes/wavefront/buoy-blender/";
  private static readonly BUOY_FILE_NAME = "buoy-blender-v1.obj";
  private static readonly BUOY_BOUNDS = { width: 1.2, depth: 1.2, height: 1.5 };

  constructor(sceneContainer: SceneContainer, world: GameWorld) {
    this.sceneContainer = sceneContainer;
    this.world = world;
    this.terrain = world.centerTerrain;
    this.targetPositionA = new THREE.Vector3(
      this.terrain.worldSize.width / 2.0 - 160.0,
      0.0,
      this.terrain.worldSize.depth / 2.0 - 20.0
    );
    this.targetPositionA.y = this.groundAt(this.targetPositionA.x, this.targetPositionA.z) + 25.0;
  }

  private groundAt(x: number, z: number): number {
    return this.world.getGroundDepthAt(x, z, this.terrain);
  }

  /**
   * Load all level content. Requires the game logic manager (nav points are registered there).
   *
   * @returns {Promise<void>} Resolves when the nav points are placed and the chapter was started.
   */
  load(params: Params): Promise<void> {
    this.loadModels();
    if (params.getBoolean("addGroundBuoys", false)) {
      this.addGroundBuoys();
    }
    this.addGeometer();
    return this.addNavpoints().finally(() => {
      new Chapter00(this.sceneContainer, this.terrain);
    });
  }

  private loadModels() {
    // OBJ: concrete ring
    const ring = this.placement("gameasset-concretering", "OBJ Object", { width: 40.0, depth: 40.0, height: 12.0 }, -130.0, -135.0, 0.0);
    new ObjFileHandler().loadObjFile(
      "resources/meshes/wavefront/concrete-ring/",
      "newscene.obj",
      { targetBounds: ring.targetBounds, targetPosition: ring.targetPosition },
      this.makeModelCallback(ring)
    );

    // Collada: concrete walls
    const walls = this.placement("gameasset-concretewalls-dae", "Collada Object", { width: 20.0, depth: 20.0, height: 40.0 }, -130.0, -135.0, 5.0);
    new ColladaFileHandler(this.sceneContainer).loadColladaFile(
      "resources/meshes/collada/concrete-walls/",
      "concrete-walls-a-1-png2.dae",
      { targetBounds: walls.targetBounds, targetPosition: walls.targetPosition },
      this.makeModelCallback(walls)
    );

    // FBX: concrete walls
    const fbx = this.placement("gameasset-concretewalls-fbx", "FBX Object", { width: 20.0, depth: 20.0, height: 40.0 }, -110.0, -115.0, 0.0);
    new FbxFileHandler(this.sceneContainer).loadFbxFile(
      "resources/meshes/fbx/concrete-walls/",
      "concrete-walls-a.fbx",
      { targetBounds: fbx.targetBounds, targetPosition: fbx.targetPosition },
      this.makeModelCallback(fbx)
    );
  }

  /** A model placement on the ground (plus a height offset) at the given x-z position. */
  private placement(
    navpointId: string,
    label: string,
    targetBounds: ModelPlacement["targetBounds"],
    x: number,
    z: number,
    heightOffset: number
  ): ModelPlacement {
    return { navpointId, label, targetBounds, targetPosition: { x, y: this.groundAt(x, z) + heightOffset, z } };
  }

  /** After loading: make the model collidable and add a (non-route) nav point for it. */
  private makeModelCallback(placement: ModelPlacement): (loadedObject: THREE.Object3D) => void {
    return (loadedObject: THREE.Object3D) => {
      this.world.addVisibleBoundingBox(loadedObject);
      this.world.addCollidable(loadedObject);
      this.sceneContainer.addNavpoint({
        id: placement.navpointId,
        position: loadedObject.position,
        label: placement.label,
        detectionDistance: 0.0,
        isDisabled: false,
        type: "default",
        userData: { isCurrentlyInRange: false },
        object3D: loadedObject
      });
    };
  }

  /** Debug: a grid of small red spheres on the center terrain tile (URL param `addGroundBuoys=true`). */
  private addGroundBuoys() {
    const terrain = this.terrain;
    const countPerAxis = 25;
    const stepSizeX = terrain.worldSize.width / countPerAxis;
    const stepSizeZ = terrain.worldSize.depth / countPerAxis;
    const buoyMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    for (let x = 0; x < terrain.worldSize.width; x += stepSizeX) {
      for (let z = 0; z < terrain.worldSize.depth; z += stepSizeZ) {
        const heightValue = terrain.getHeightAtRelativePosition(x, z);
        const buoy = new THREE.Mesh(new THREE.SphereGeometry(1.5), buoyMaterial);
        buoy.position.set(terrain.bounds.min.x + x, terrain.bounds.min.y + heightValue, terrain.bounds.min.z + z);
        buoy.position.add(terrain.mesh.position);
        buoy.position.y += 46.0; // Lift them so the ground buoys are definitely visible (above ground)
        this.world.scene.add(buoy);
      }
    }
  }

  /** Place the nav buoys and add them as route nav points (Nav A, Nav B, ...). */
  private addNavpoints(): Promise<void> {
    const targetPositionB = new THREE.Vector3(
      this.terrain.worldSize.width / 2.0 - 20.0,
      0.0,
      this.terrain.worldSize.depth / 2.0 - 160.0
    );
    targetPositionB.y = this.groundAt(targetPositionB.x, targetPositionB.z) + 25.0;

    return this.addBuoysAt([this.targetPositionA, targetPositionB])
      .then((buoys: Array<THREE.Object3D>) => {
        buoys.forEach((buoy: THREE.Object3D, i: number) => {
          const nameCharacter = numToChar(i);
          const navpoint: Navpoint = {
            id: "navpoint-" + nameCharacter,
            position: buoy.position,
            label: "Nav " + nameCharacter.toUpperCase(),
            detectionDistance: 25.0,
            isDisabled: i != 0,
            type: "nav",
            userData: { isCurrentlyInRange: false },
            object3D: buoy
          };
          this.sceneContainer.addNavpoint(navpoint, true);
        });
      })
      .catch((error: any) => {
        console.error("[LevelLoader] Failed to add buoys.", error);
        throw error;
      });
  }

  /** Load the nav buoy mesh (cached) and add one copy at each of the given positions. */
  addBuoysAt(targetPositions: Array<THREE.Vector3>): Promise<Array<THREE.Object3D>> {
    return MediaStorage.getObjMesh(LevelLoader.BUOY_BASE_PATH, LevelLoader.BUOY_FILE_NAME, LevelLoader.BUOY_BOUNDS).then(
      (loadedObject: THREE.Object3D) =>
        targetPositions.map((targetPosition: THREE.Vector3) => {
          const buoyCopy = loadedObject.clone();
          buoyCopy.position.set(targetPosition.x, targetPosition.y, targetPosition.z);
          this.world.scene.add(buoyCopy);
          return buoyCopy;
        })
    );
  }

  /** Load the nav buoy mesh (cached) and add one copy at the given position. */
  /**
   * Create the computer controlled submarines. Their nav point markers are added, too.
   *
   * One boat patrols a loop between the player's start and Nav A, 20 units above the ground.
   */
  createNpcSubmarines(playerStart: THREE.Vector3): Array<NpcSubmarine> {
    const center = playerStart.clone().lerp(this.targetPositionA, 0.5);
    const radius = 70.0;
    const waypoints: Array<THREE.Vector3> = [];
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      const x = center.x + Math.cos(angle) * radius;
      const z = center.z + Math.sin(angle) * radius;
      waypoints.push(new THREE.Vector3(x, this.groundAt(x, z) + 20.0, z));
    }
    const start = waypoints[waypoints.length - 1].clone();
    const npc = new NpcSubmarine(this.world.scene, {
      position: start,
      waypoints,
      getGroundHeight: (x: number, z: number) => this.world.getGroundDepthAt(x, z)
    });
    this.sceneContainer.addNavpoint({
      id: "npc-submarine-1",
      position: npc.body.position,
      label: "Submarine",
      detectionDistance: 0.0,
      isDisabled: false,
      type: "default",
      userData: { isCurrentlyInRange: false },
      object3D: npc.body.hull
    });
    return [npc];
  }

  addBuoyAt(targetPosition: THREE.Vector3): Promise<THREE.Object3D> {
    return this.addBuoysAt([targetPosition]).then(buoys => buoys[0]);
  }

  private addGeometer() {
    const geometerCoords = { x: -80.0, z: -40.0 };
    const heightValue = this.terrain.getHeightAtRelativePosition(geometerCoords.x, geometerCoords.z);
    const geometerTexture = new THREE.TextureLoader().load("resources/img/geometer-128x1024.png");
    const geometerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, map: geometerTexture });
    const geometerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), geometerMaterial);
    geometerMesh.position.set(geometerCoords.x, heightValue, geometerCoords.z);
    this.world.scene.add(geometerMesh);
  }
}
