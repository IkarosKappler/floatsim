/**
 * The central container of the game. It creates the parts of the game, wires them
 * together and owns the game state (running, paused, chapter ended, docking).
 *
 * The work itself is done by the parts:
 *  - GameLoop          one clock read and one time step per frame for all systems
 *  - GameWorld         scene, lights, endless terrain, ground height lookups
 *  - HudDataProvider   creates and updates the HUD data
 *  - LevelLoader       models, nav buoys, nav points, geometer, chapter
 *
 * The public fields and methods are kept, so other components can keep using them.
 *
 * @author   Ikaros Kappler
 * @date     2023-03-07
 * @modified 2026-12-29 Split into GameLoop, GameWorld, HudDataProvider and LevelLoader.
 * @version  2.0.0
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
import { GameLoop } from "./GameLoop";
import { GameWorld } from "./GameWorld";
import { LevelLoader } from "../gamelogic/LevelLoader";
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
    readonly navpoints: Array<Navpoint>;
    readonly gameLogicManager: GameLogicManager;
    readonly messageBox: MessageBox;
    readonly gameListeners: GameListeners;
    readonly world: GameWorld;
    readonly gameLoop: GameLoop;
    readonly levelLoader: LevelLoader;
    private readonly hudDataProvider;
    /** The Ammo.js physics demo, only if enabled by the URL param `physicsDemo=true`. */
    private readonly physicsHandler;
    private audioPlayer;
    private isGameRunning;
    private isGamePaused;
    private readonly initializationPromise;
    constructor(params: Params);
    private static makeSceneData;
    private static makeTweakParams;
    /**
     * Register everything that runs once per frame, in this order.
     */
    private registerFrameSystems;
    initializGame(): Promise<void>;
    startGame(): void;
    /**
     * Animate the cutscene shutter from `startValue` (0..100) in steps of `stepSize` every `stepDelayMS`.
     * @returns {Promise<void>} Resolves when the shutter is completely open (100) or closed (0).
     */
    private startShutterSequence;
    togglePause(): void;
    setChapterEnded(): void;
    initializDockingSequence(): void;
    addNavpoint(navpoint: Navpoint, addToRoute?: boolean): void;
    /** @see LevelLoader.addBuoyAt */
    addBuoyAt(targetPosition: THREE.Vector3): Promise<THREE.Object3D>;
    /** @see GameWorld.getGroundDepthAt */
    getGroundDepthAt(xPosAbs: number, zPosAbs: number, terrain?: PerlinTerrain): number;
    /** @see GameWorld.addVisibleBoundingBox */
    addVisibleBoundingBox(object: THREE.Object3D, color?: THREE.ColorRepresentation): void;
    private initializeAudio;
    onWindowResize(): void;
}
