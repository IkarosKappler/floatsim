/**
 * Loads and places the content of the level: models, nav buoys, nav points, the geometer
 * and the story chapter.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
import * as THREE from "three";
import { GameWorld } from "../components/GameWorld";
import { SceneContainer } from "../components/SceneContainer";
import { Params } from "../utils/Params";
export declare class LevelLoader {
    private readonly sceneContainer;
    private readonly world;
    private readonly terrain;
    /** The position of the first nav buoy (the camera looks at it initially). */
    readonly targetPositionA: THREE.Vector3;
    private static readonly BUOY_BASE_PATH;
    private static readonly BUOY_FILE_NAME;
    private static readonly BUOY_BOUNDS;
    constructor(sceneContainer: SceneContainer, world: GameWorld);
    private groundAt;
    /**
     * Load all level content. Requires the game logic manager (nav points are registered there).
     *
     * @returns {Promise<void>} Resolves when the nav points are placed and the chapter was started.
     */
    load(params: Params): Promise<void>;
    private loadModels;
    /** A model placement on the ground (plus a height offset) at the given x-z position. */
    private placement;
    /** After loading: make the model collidable and add a (non-route) nav point for it. */
    private makeModelCallback;
    /** Debug: a grid of small red spheres on the center terrain tile (URL param `addGroundBuoys=true`). */
    private addGroundBuoys;
    /** Place the nav buoys and add them as route nav points (Nav A, Nav B, ...). */
    private addNavpoints;
    /** Load the nav buoy mesh (cached) and add one copy at each of the given positions. */
    addBuoysAt(targetPositions: Array<THREE.Vector3>): Promise<Array<THREE.Object3D>>;
    /** Load the nav buoy mesh (cached) and add one copy at the given position. */
    addBuoyAt(targetPosition: THREE.Vector3): Promise<THREE.Object3D>;
    private addGeometer;
}
