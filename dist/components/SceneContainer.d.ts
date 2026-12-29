/**
 * @author  Ikaros Kappler
 * @date    2023-03-07
 * @version 1.0.0
 */
import * as THREE from "three";
import { SubmarineControls } from "./SubmarineControls";
import { Stats } from "../Stats";
import { PerlinTerrain } from "./environment/PerlinTerrain";
import { HudComponent } from "./hud/HudComponent";
import { HUDData, ISceneContainer, Navpoint, SceneData, Size2Immutable, TweakParams } from "./interfaces";
import { FogHandler } from "./environment/FogHandler";
import { Params } from "../utils/Params";
import { CockpitScene } from "./cockpit/CockpitScene";
import { GameLogicManager } from "../gamelogic/GameLogicManager";
import { MessageBox } from "../dom/MessageBox";
import { GameListeners } from "../utils/GameListeners";
export declare class SceneContainer implements ISceneContainer {
    readonly scene: THREE.Scene;
    readonly renderer: THREE.WebGLRenderer;
    readonly rendererSize: Size2Immutable;
    readonly stats: Stats;
    readonly controls: SubmarineControls;
    readonly cockpitScene: CockpitScene;
    readonly hud: HudComponent;
    readonly fogHandler: FogHandler;
    readonly sceneData: SceneData;
    readonly tweakParams: TweakParams;
    readonly hudData: HUDData;
    readonly camera: THREE.PerspectiveCamera;
    readonly clock: THREE.Clock;
    readonly collidableMeshes: Array<THREE.Object3D>;
    readonly terrainSegments: Array<PerlinTerrain>;
    /** Generates the endless sea floor tiles around the player. */
    private terrainManager;
    readonly navpoints: Array<Navpoint>;
    readonly gameLogicManager: GameLogicManager;
    readonly messageBox: MessageBox;
    private audioPlayer;
    readonly gameListeners: GameListeners;
    private isGameRunning;
    private isGamePaused;
    private initializationPromise;
    private targetPositionA;
    constructor(params: Params);
    initializGame(): Promise<void>;
    startGame(): void;
    private startShutterSequence;
    togglePause(): void;
    setChapterEnded(): void;
    initializDockingSequence(): void;
    makeTerrain(): PerlinTerrain;
    loadConcrete(terrain: PerlinTerrain): void;
    loadConcreteRing(terrain: PerlinTerrain): void;
    loadConcreteWalls(terrain: PerlinTerrain): void;
    loadFBXStruff(terrain: PerlinTerrain): void;
    addGroundBuoys(terrain: PerlinTerrain): void;
    addNavpoints(terrain: PerlinTerrain): Promise<void>;
    addNavpoint(navpoint: Navpoint, addToRoute?: boolean): void;
    private addBuoysAt;
    addBuoyAt(targetPosition: THREE.Vector3): Promise<THREE.Object3D>;
    private addGeometer;
    getShipVerticalInclination(): number;
    /**
     * Get the left/right inclination (bank) of the ship in radians.
     * Measured as the angle between the camera's local right axis and the horizontal plane.
     * Positive means the right side is up.
     */
    getShipRollInclination(): number;
    /**
     * Get the absolute ground height at the given world position, looked up in the
     * terrain tile containing it. The `terrain` parameter is only a fallback (kept for
     * backwards compatibility) in case the tile manager does not know the position.
     *
     * @returns The ground height or NEGATIVE_INFINITY if no tile was generated there (yet).
     */
    getGroundDepthAt(xPosAbs: number, zPosAbs: number, terrain?: PerlinTerrain): number;
    addVisibleBoundingBox(object: THREE.Object3D, color?: THREE.ColorRepresentation): void;
    initializeAudio(): Promise<void>;
    onWindowResize(): void;
}
