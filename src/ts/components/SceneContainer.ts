/**
 * The central container of the game. It creates the parts of the game, wires them
 * together and owns the game state (running, paused, chapter ended, docking).
 *
 * The work itself is done by the parts:
 *  - GameLoop          one clock read and one time step per frame for all systems
 *  - GameWorld         scene, lights, endless terrain, ground height lookups
 *  - HudDataProvider   creates and updates the HUD data
 *  - submarine/        the player's boat: SubmarineBody (physics), SubmarineController
 *                      (keyboard/mouse) and SubmarineCameraRig (camera follows the hull)
 *  - LevelLoader       models, nav buoys, nav points, geometer, chapter
 *  - PhysicsWorld      collisions (Rapier); loaded asynchronously, the sub moves freely until then
 *
 * The public fields and methods are kept, so other components can keep using them.
 *
 * @author   Ikaros Kappler
 * @date     2023-03-07
 * @modified 2026-12-29 Split into GameLoop, GameWorld, HudDataProvider and LevelLoader.
 * @modified 2026-12-30 Split the submarine controls into body, controller and camera rig.
 * @version  2.1.0
 */

import * as THREE from "three";
import { SubmarineBody } from "./submarine/SubmarineBody";
import { SubmarineController } from "./submarine/SubmarineController";
import { SubmarineCameraRig } from "./submarine/SubmarineCameraRig";
import Stats from "three/examples/jsm/libs/stats.module.js";
import { PerlinTerrain } from "./environment/PerlinTerrain";
import { HudComponent } from "./hud/HudComponent";
import {
  HUDData,
  IDimension2,
  ISceneContainer,
  Navpoint,
  SceneData,
  Size2Immutable,
  SonarContact,
  StationData,
  TweakParams,
  UpdateableComponent
} from "./interfaces";
import { FogHandler } from "./environment/FogHandler";
import { Params } from "../utils/Params";
import { AudioPlayer } from "../utils/AudioPlayer";
import { FloatingParticles } from "./environment/FloatingParticles";
import { CockpitScene } from "./cockpit/CockpitScene";
import { GameLogicManager } from "../gamelogic/GameLogicManager";
import { MessageBox } from "../dom/MessageBox";
import { GameListeners } from "../utils/GameListeners";
import { GameLoop, FrameInfo } from "./GameLoop";
import { GameWorld } from "./GameWorld";
import { HudDataProvider } from "./hud/HudDataProvider";
import { LevelLoader } from "../gamelogic/LevelLoader";
import { PhysicsWorld } from "./physics/PhysicsWorld";
import { NpcSubmarine } from "./submarine/NpcSubmarine";

export class SceneContainer implements ISceneContainer {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly rendererSize: Size2Immutable;
  readonly stats: Stats;
  readonly submarine: SubmarineBody;
  readonly controls: SubmarineController;
  readonly cameraRig: SubmarineCameraRig;
  /** Computer controlled submarines. */
  readonly npcSubmarines: Array<NpcSubmarine>;
  readonly sonarContacts: Array<SonarContact> = [];
  readonly cockpitScene: CockpitScene;
  readonly hud: HudComponent;
  readonly fogHandler: FogHandler;
  readonly sceneData: SceneData;
  readonly tweakParams: TweakParams;
  readonly hudData: HUDData;

  // Implement ISceneContainer
  readonly camera: THREE.PerspectiveCamera;
  readonly clock: THREE.Clock;
  readonly collidableMeshes: Array<THREE.Object3D>;
  readonly terrainSegments: Array<PerlinTerrain>;
  // General nav points (not game relevant)
  readonly navpoints: Array<Navpoint>;
  readonly gameLogicManager: GameLogicManager;
  readonly messageBox: MessageBox;
  readonly gameListeners: GameListeners;

  // The parts
  readonly world: GameWorld;
  readonly gameLoop: GameLoop;
  readonly levelLoader: LevelLoader;
  private readonly hudDataProvider: HudDataProvider;
  private audioPlayer: AudioPlayer;

  private isGameRunning: boolean = false;
  private isGamePaused: boolean = false;
  private readonly initializationPromise: Promise<unknown[]>;

  constructor(params: Params) {
    this.clock = new THREE.Clock();
    this.navpoints = [];
    this.rendererSize = { width: window.innerWidth, height: window.innerHeight };
    this.gameListeners = new GameListeners();
    this.sceneData = SceneContainer.makeSceneData(params);
    this.tweakParams = SceneContainer.makeTweakParams(params);

    // --- Renderer and camera ---
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = !params.getBoolean("disableShadows", false);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(this.tweakParams.cameraFov, window.innerWidth / window.innerHeight, 1, 10000);

    // --- World (scene, lights, terrain) ---
    this.world = new GameWorld(this.sceneData);
    this.scene = this.world.scene;
    this.collidableMeshes = this.world.collidableMeshes;
    this.terrainSegments = this.world.terrainSegments;
    const terrain = this.world.centerTerrain;

    this.fogHandler = new FogHandler(this);
    this.scene.background = new THREE.Color(this.fogHandler.fogNormalColor);
    this.scene.fog = new THREE.FogExp2(this.fogHandler.fogNormalColor.getHex(), this.tweakParams.fogDensity);

    // --- Submarine (thrust, drag, buoyancy, inclination), its input and the camera ---
    // Initial position: heading towards the first nav buoy
    this.levelLoader = new LevelLoader(this, this.world);
    this.submarine = new SubmarineBody({
      minPitch: this.tweakParams.minShipUpAngle,
      maxPitch: this.tweakParams.maxShipUpAngle
    });
    this.submarine.setPose(new THREE.Vector3(275, 75 + this.sceneData.initialDepth, 275), this.levelLoader.targetPositionA);
    this.controls = new SubmarineController(this.submarine, this.renderer.domElement);
    this.cameraRig = new SubmarineCameraRig(this.camera, this.submarine.hull);
    this.cameraRig.update();
    // To get the cockpit visible we also need to add the camera to the scene
    this.scene.add(this.camera);

    // --- Cockpit and HUD ---
    this.cockpitScene = new CockpitScene(this, this.renderer.domElement.width, this.renderer.domElement.height);
    this.hud = new HudComponent(
      this.renderer.domElement.width,
      this.renderer.domElement.height,
      new THREE.Color(params.getString("hudColor", "#00c868")),
      new THREE.Color(params.getString("hudWarningColor", "#c88800"))
    );

    this.stats = Stats();
    document.body.appendChild(this.stats.dom);

    this.hudDataProvider = new HudDataProvider(params, this.submarine, (x: number, z: number) =>
      this.getGroundDepthAt(x, z)
    );
    this.hudData = this.hudDataProvider.hudData;

    // --- Floating particles ---
    const updateables: Array<UpdateableComponent> = [];
    const particleDensity = 0.00001;
    // TODO: terrain.bounds is always at (0,0,0), the initialDepth is ignored!
    const particleBounds = terrain.bounds.clone();
    particleBounds.min.y += this.sceneData.initialDepth;
    particleBounds.max.y += this.sceneData.initialDepth;
    updateables.push(new FloatingParticles(this, `resources/img/particle-a-256.png`, particleBounds, particleDensity));
    updateables.push(new FloatingParticles(this, `resources/img/particle-b-256.png`, particleBounds, particleDensity));

    // --- Game logic and level content ---
    this.gameLogicManager = new GameLogicManager(this);
    this.messageBox = new MessageBox();
    this.npcSubmarines = this.levelLoader.createNpcSubmarines(this.submarine.position);
    this.npcSubmarines.forEach(npc => this.sonarContacts.push(npc.body));
    this.levelLoader.load(params).catch((error: any) => {
      console.error("[SceneContainer] Failed to load the level content.", error);
    });

    window.addEventListener("resize", () => this.onWindowResize());
    this.onWindowResize();

    // --- The main loop ---
    this.gameLoop = new GameLoop(this.clock, () => this.tweakParams.isRendering);
    this.registerFrameSystems(updateables);

    this.initializationPromise = Promise.all([
      // Collisions (Rapier is a WebAssembly module and loads asynchronously)
      this.initializePhysics(),
      // Start rendering
      Promise.resolve().then(() => this.gameLoop.start()),
      // Only after the "Start" button was hit (user interaction) audio can play.
      this.initializeAudio()
    ]);
  } // END constructor

  private static makeSceneData(params: Params): SceneData {
    return {
      initialDepth: params.getNumber("initialDepth", -898.0),
      deepFogDepth: { max: -1200, min: -2000 },
      highFogDepth: { max: -100, min: -500 }
    };
  }

  private static makeTweakParams(params: Params): TweakParams {
    return {
      sonarX: 0,
      sonarY: 0,
      sonarZ: 0,
      sonarEnabled: params.getBoolean("sonarEnabled", true),
      sonarRange: params.getNumber("sonarRange", 150.0),
      sonarDensity: Math.round(params.getNumber("sonarDensity", 28)),
      sonarMode: params.getString("sonarMode", "ping") === "ping" ? "ping" : "sweep",
      sonarSweepTime: Math.max(0.0, params.getNumber("sonarSweepTime", 5.0)),
      sonarPingTime: Math.max(0.0, params.getNumber("sonarPingTime", 5.0)),
      compassX: 0,
      compassY: 0,
      compassZ: 0,
      isRendering: true,
      highlightHudFragments: false,
      cutsceneShutterValue: 1.0,
      lineHeight: 14,
      fontSize: 14,
      maxShipUpAngle: Math.PI * 0.25, // 45 degree
      minShipUpAngle: -Math.PI * 0.25, // -45 degree
      cameraFov: 30,
      fogDensity: 0.005
    };
  }

  /**
   * Register everything that runs once per frame, in this order.
   */
  private registerFrameSystems(updateables: Array<UpdateableComponent>) {
    let lastGameLogicTime = 0.0;
    this.gameLoop
      .add("simulation", (frame: FrameInfo) => {
        this.fogHandler.updateFogColor();
        this.submarine.update(frame.deltaTime, this.controls.update(frame.deltaTime));
        this.cameraRig.update();
        this.npcSubmarines.forEach(npc => npc.update(frame.deltaTime));
        this.stats.update();
        updateables.forEach(updateable => updateable.update(frame.elapsedTime, frame.deltaTime));
        this.world.update(frame, this.submarine.position);
        this.world.physics?.step();
      })
      .add("hudData", () => {
        // Update before the HUD is drawn, so the HUD shows this frame's state.
        this.hudDataProvider.update();
      })
      .add("render", () => {
        this.renderer.render(this.scene, this.camera);
        this.cockpitScene.beforeRender(this, this.hudData, this.tweakParams);
        this.hud.beforeRender(this, this.hudData, this.tweakParams);
        this.cockpitScene.renderFragment(this.renderer);
        this.hud.renderFragment(this.renderer);
      })
      .add("gameLogic", (frame: FrameInfo) => {
        if (!this.isGameRunning) {
          return;
        }
        // Check each second.
        if (frame.elapsedTime - lastGameLogicTime > 1) {
          this.gameLogicManager.update(frame.elapsedTime, lastGameLogicTime);
          lastGameLogicTime = frame.elapsedTime;
        }
      });
  }

  initializGame(): Promise<void> {
    return this.initializationPromise.then(() => {
      this.gameListeners.fireGameReadyChanged();
    });
  }

  startGame() {
    if (this.isGameRunning) {
      console.debug("[SceneContainer] Cannot start game a second time. Game is already running.");
      return;
    }
    const gameInitiallyStarting = !this.isGamePaused;
    this.isGameRunning = true;
    this.audioPlayer.play();
    this.messageBox.showMessage("Game started.\nGo to Nav A.\nFor help press H.");
    if (gameInitiallyStarting) {
      this.startShutterSequence(0, 2, 50);
    }
  }

  /**
   * Animate the cutscene shutter from `startValue` (0..100) in steps of `stepSize` every `stepDelayMS`.
   * @returns {Promise<void>} Resolves when the shutter is completely open (100) or closed (0).
   */
  private startShutterSequence(startValue: number, stepSize: number, stepDelayMS: number): Promise<void> {
    return new Promise<void>(accept => {
      let shutterValue = startValue; // 0..100
      this.tweakParams.cutsceneShutterValue = startValue;
      const timer = globalThis.setInterval(() => {
        shutterValue += stepSize;
        this.tweakParams.cutsceneShutterValue = THREE.MathUtils.clamp(shutterValue / 100.0, 0.0, 1.0);
        if (shutterValue >= 100 || shutterValue < 0) {
          globalThis.clearInterval(timer);
          accept();
        }
      }, stepDelayMS);
    });
  }

  togglePause() {
    this.isGameRunning = !this.isGameRunning;
    this.isGamePaused = !this.isGameRunning;
    this.controls.enabled = !this.isGamePaused;
    this.gameListeners.fireGameRunningChanged(this.isGameRunning, this.isGamePaused);
  }

  setChapterEnded() {
    this.isGameRunning = !this.isGameRunning;
    this.isGamePaused = false;
    this.controls.enabled = false;
    this.gameListeners.fireGameRunningChanged(this.isGameRunning, this.isGamePaused);
  }

  initializDockingSequence() {
    // Release controls ...
    const station: StationData = { id: "anning-anchorage", name: "Anning Anchorage" };
    this.setChapterEnded();
    this.gameListeners.fireDockedAtStation(station, true); // Docking in progress (docking not complete)
    this.startShutterSequence(100, -2, 50).then(() => {
      this.gameListeners.fireDockedAtStation(station, false); // Not in progress (docking complete)
    });
  }

  addNavpoint(navpoint: Navpoint, addToRoute?: boolean) {
    // Add to visible nav points
    this.navpoints.push(navpoint);
    this.gameLogicManager.navigationManager.addNavpoint(navpoint);
    // And add to navpoint router?
    if (addToRoute) {
      this.gameLogicManager.navpointRouter.addToRoute(navpoint);
    }
  }

  /** @see LevelLoader.addBuoyAt */
  addBuoyAt(targetPosition: THREE.Vector3): Promise<THREE.Object3D> {
    return this.levelLoader.addBuoyAt(targetPosition);
  }

  /** @see GameWorld.getGroundDepthAt */
  getGroundDepthAt(xPosAbs: number, zPosAbs: number, terrain?: PerlinTerrain): number {
    return this.world.getGroundDepthAt(xPosAbs, zPosAbs, terrain);
  }

  /** @see GameWorld.addVisibleBoundingBox */
  addVisibleBoundingBox(object: THREE.Object3D, color?: THREE.ColorRepresentation) {
    this.world.addVisibleBoundingBox(object, color);
  }

  private initializePhysics(): Promise<void> {
    return PhysicsWorld.create().then((physics: PhysicsWorld) => {
      this.world.attachPhysics(physics);
      this.submarine.collision = physics.createMover(this.submarine.params.collisionRadius, this.submarine.position);
      this.npcSubmarines.forEach(npc => npc.attachPhysics(physics));
    });
  }

  private initializeAudio(): Promise<void> {
    this.audioPlayer = new AudioPlayer("resources/audio/underwater-ambiencewav-14428.mp3", "audio/mp3");
    // Audio can only play after a user interaction: startGame() starts it.
    return Promise.resolve();
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    (this.rendererSize as IDimension2).width = window.innerWidth;
    (this.rendererSize as IDimension2).height = window.innerHeight;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.cockpitScene.updateSize(window.innerWidth, window.innerHeight);
    this.hud.updateSize(this.renderer.domElement.width, this.renderer.domElement.height);
  }
}
