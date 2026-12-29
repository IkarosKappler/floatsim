/**
 * The 3D world: the scene, its lights, the endless sea floor and collision lookups.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
import * as THREE from "three";
import { PerlinTerrain } from "./environment/PerlinTerrain";
import { TerrainManager } from "./environment/TerrainManager";
import { SceneData } from "./interfaces";
import { FrameInfo } from "./GameLoop";
export declare class GameWorld {
    readonly scene: THREE.Scene;
    /** Objects the sub can collide with (terrain tiles and loaded models). */
    readonly collidableMeshes: Array<THREE.Object3D>;
    /** All generated terrain tiles. */
    readonly terrainSegments: Array<PerlinTerrain>;
    /** Generates the endless sea floor tiles around the player. */
    readonly terrainManager: TerrainManager;
    /** The terrain tile at the world origin (generated right away, objects are placed on it). */
    readonly centerTerrain: PerlinTerrain;
    constructor(sceneData: SceneData);
    private addLights;
    /**
     * Per frame: add missing sea floor tiles around the player (at most one per frame)
     * and animate the terrain materials.
     */
    update(frame: FrameInfo, playerPosition: THREE.Vector3): void;
    /**
     * Get the absolute ground height at the given world position, looked up in the
     * terrain tile containing it. The `terrain` parameter is only a fallback in case the
     * tile manager does not know the position.
     *
     * @returns The ground height or NEGATIVE_INFINITY if no tile was generated there (yet).
     */
    getGroundDepthAt(xPosAbs: number, zPosAbs: number, terrain?: PerlinTerrain): number;
    /** Add a wireframe box around the object (debug helper). */
    addVisibleBoundingBox(object: THREE.Object3D, color?: THREE.ColorRepresentation): void;
}
