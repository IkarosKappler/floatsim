"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SceneContainer = void 0;
var THREE = __importStar(require("three"));
var SubmarineControls_1 = require("./SubmarineControls");
var Stats_1 = require("../Stats");
var HudComponent_1 = require("./hud/HudComponent");
var FogHandler_1 = require("./environment/FogHandler");
var PhysicsHandler_1 = require("./PhysicsHandler");
var AudioPlayer_1 = require("../utils/AudioPlayer");
var FloatingParticles_1 = require("./environment/FloatingParticles");
var CockpitScene_1 = require("./cockpit/CockpitScene");
var GameLogicManager_1 = require("../gamelogic/GameLogicManager");
var MessageBox_1 = require("../dom/MessageBox");
var GameListeners_1 = require("../utils/GameListeners");
var GameLoop_1 = require("./GameLoop");
var GameWorld_1 = require("./GameWorld");
var HudDataProvider_1 = require("./hud/HudDataProvider");
var LevelLoader_1 = require("../gamelogic/LevelLoader");
var SceneContainer = /** @class */ (function () {
    function SceneContainer(params) {
        var _this = this;
        this.isGameRunning = false;
        this.isGamePaused = false;
        this.clock = new THREE.Clock();
        this.navpoints = [];
        this.rendererSize = { width: window.innerWidth, height: window.innerHeight };
        this.gameListeners = new GameListeners_1.GameListeners();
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
        this.world = new GameWorld_1.GameWorld(this.sceneData);
        this.scene = this.world.scene;
        this.collidableMeshes = this.world.collidableMeshes;
        this.terrainSegments = this.world.terrainSegments;
        var terrain = this.world.centerTerrain;
        this.fogHandler = new FogHandler_1.FogHandler(this);
        this.scene.background = new THREE.Color(this.fogHandler.fogNormalColor);
        this.scene.fog = new THREE.FogExp2(this.fogHandler.fogNormalColor.getHex(), this.tweakParams.fogDensity);
        // Initial camera position: look at the first nav buoy
        this.levelLoader = new LevelLoader_1.LevelLoader(this, this.world);
        this.camera.position.set(275, 75 + this.sceneData.initialDepth, 275);
        this.camera.lookAt(this.levelLoader.targetPositionA);
        // To get the cockpit visible we also need to add the camera to the scene
        this.scene.add(this.camera);
        // --- Cockpit and HUD ---
        this.cockpitScene = new CockpitScene_1.CockpitScene(this, this.renderer.domElement.width, this.renderer.domElement.height);
        this.hud = new HudComponent_1.HudComponent(this.renderer.domElement.width, this.renderer.domElement.height, new THREE.Color(params.getString("hudColor", "#00c868")), new THREE.Color(params.getString("hudWarningColor", "#c88800")));
        // --- Submarine controls (thrust, drag, buoyancy, inclination) ---
        this.controls = new SubmarineControls_1.SubmarineControls(this.camera, this.renderer.domElement, {
            minPitch: this.tweakParams.minShipUpAngle,
            maxPitch: this.tweakParams.maxShipUpAngle
        });
        this.controls.getGroundHeight = function (x, z) { return _this.getGroundDepthAt(x, z); };
        this.stats = new Stats_1.Stats.Stats();
        document.body.appendChild(this.stats.domElement);
        this.hudDataProvider = new HudDataProvider_1.HudDataProvider(params, this.camera, this.controls, function (x, z) {
            return _this.getGroundDepthAt(x, z);
        });
        this.hudData = this.hudDataProvider.hudData;
        // --- Floating particles ---
        var updateables = [];
        var particleDensity = 0.00001;
        // TODO: terrain.bounds is always at (0,0,0), the initialDepth is ignored!
        var particleBounds = terrain.bounds.clone();
        particleBounds.min.y += this.sceneData.initialDepth;
        particleBounds.max.y += this.sceneData.initialDepth;
        updateables.push(new FloatingParticles_1.FloatingParticles(this, "resources/img/particle-a-256.png", particleBounds, particleDensity));
        updateables.push(new FloatingParticles_1.FloatingParticles(this, "resources/img/particle-b-256.png", particleBounds, particleDensity));
        // --- Game logic and level content ---
        this.gameLogicManager = new GameLogicManager_1.GameLogicManager(this);
        this.messageBox = new MessageBox_1.MessageBox();
        this.levelLoader.load(params).catch(function (error) {
            console.error("[SceneContainer] Failed to load the level content.", error);
        });
        // The Ammo.js physics demo (its own hidden terrain plus falling test objects) is not used
        // by the game yet. Enable it with the URL param `physicsDemo=true`.
        this.physicsHandler = params.getBoolean("physicsDemo", false) ? new PhysicsHandler_1.PhysicsHandler(this, terrain) : null;
        window.addEventListener("resize", function () { return _this.onWindowResize(); });
        this.onWindowResize();
        // --- The main loop ---
        this.gameLoop = new GameLoop_1.GameLoop(this.clock, function () { return _this.tweakParams.isRendering; });
        this.registerFrameSystems(updateables);
        this.initializationPromise = Promise.all([
            // Start rendering (after the physics engine was started, if enabled).
            (this.physicsHandler ? this.physicsHandler.start() : Promise.resolve(true)).then(function () { return _this.gameLoop.start(); }),
            // Only after the "Start" button was hit (user interaction) audio can play.
            this.initializeAudio()
        ]);
    } // END constructor
    SceneContainer.makeSceneData = function (params) {
        return {
            initialDepth: params.getNumber("initialDepth", -898.0),
            deepFogDepth: { max: -1200, min: -2000 },
            highFogDepth: { max: -100, min: -500 }
        };
    };
    SceneContainer.makeTweakParams = function (params) {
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
            maxShipUpAngle: Math.PI * 0.25,
            minShipUpAngle: -Math.PI * 0.25,
            cameraFov: 30,
            fogDensity: 0.005
        };
    };
    /**
     * Register everything that runs once per frame, in this order.
     */
    SceneContainer.prototype.registerFrameSystems = function (updateables) {
        var _this = this;
        var lastGameLogicTime = 0.0;
        this.gameLoop
            .add("simulation", function (frame) {
            _this.fogHandler.updateFogColor();
            _this.controls.update(frame.deltaTime);
            _this.stats.update();
            updateables.forEach(function (updateable) { return updateable.update(frame.elapsedTime, frame.deltaTime); });
            _this.world.update(frame, _this.camera.position);
        })
            .add("hudData", function () {
            // Update before the HUD is drawn, so the HUD shows this frame's state.
            _this.hudDataProvider.update();
        })
            .add("render", function () {
            _this.renderer.render(_this.scene, _this.camera);
            _this.cockpitScene.beforeRender(_this, _this.hudData, _this.tweakParams);
            _this.hud.beforeRender(_this, _this.hudData, _this.tweakParams);
            _this.cockpitScene.renderFragment(_this.renderer);
            _this.hud.renderFragment(_this.renderer);
        })
            .add("gameLogic", function (frame) {
            if (!_this.isGameRunning) {
                return;
            }
            // Check each second.
            if (frame.elapsedTime - lastGameLogicTime > 1) {
                _this.gameLogicManager.update(frame.elapsedTime, lastGameLogicTime);
                lastGameLogicTime = frame.elapsedTime;
            }
            // Update physics (only if the Ammo.js demo is enabled)
            if (_this.physicsHandler) {
                _this.physicsHandler.render(frame.deltaTime);
            }
        });
    };
    SceneContainer.prototype.initializGame = function () {
        var _this = this;
        return this.initializationPromise.then(function () {
            _this.gameListeners.fireGameReadyChanged();
        });
    };
    SceneContainer.prototype.startGame = function () {
        if (this.isGameRunning) {
            console.debug("[SceneContainer] Cannot start game a second time. Game is already running.");
            return;
        }
        var gameInitiallyStarting = !this.isGamePaused;
        this.isGameRunning = true;
        this.audioPlayer.play();
        this.messageBox.showMessage("Game started.\nGo to Nav A.\nFor help press H.");
        if (gameInitiallyStarting) {
            this.startShutterSequence(0, 2, 50);
        }
    };
    /**
     * Animate the cutscene shutter from `startValue` (0..100) in steps of `stepSize` every `stepDelayMS`.
     * @returns {Promise<void>} Resolves when the shutter is completely open (100) or closed (0).
     */
    SceneContainer.prototype.startShutterSequence = function (startValue, stepSize, stepDelayMS) {
        var _this = this;
        return new Promise(function (accept) {
            var shutterValue = startValue; // 0..100
            _this.tweakParams.cutsceneShutterValue = startValue;
            var timer = globalThis.setInterval(function () {
                shutterValue += stepSize;
                _this.tweakParams.cutsceneShutterValue = THREE.MathUtils.clamp(shutterValue / 100.0, 0.0, 1.0);
                if (shutterValue >= 100 || shutterValue < 0) {
                    globalThis.clearInterval(timer);
                    accept();
                }
            }, stepDelayMS);
        });
    };
    SceneContainer.prototype.togglePause = function () {
        this.isGameRunning = !this.isGameRunning;
        this.isGamePaused = !this.isGameRunning;
        this.controls.enabled = !this.isGamePaused;
        this.gameListeners.fireGameRunningChanged(this.isGameRunning, this.isGamePaused);
    };
    SceneContainer.prototype.setChapterEnded = function () {
        this.isGameRunning = !this.isGameRunning;
        this.isGamePaused = false;
        this.controls.enabled = false;
        this.gameListeners.fireGameRunningChanged(this.isGameRunning, this.isGamePaused);
    };
    SceneContainer.prototype.initializDockingSequence = function () {
        var _this = this;
        // Release controls ...
        var station = { id: "anning-anchorage", name: "Anning Anchorage" };
        this.setChapterEnded();
        this.gameListeners.fireDockedAtStation(station, true); // Docking in progress (docking not complete)
        this.startShutterSequence(100, -2, 50).then(function () {
            _this.gameListeners.fireDockedAtStation(station, false); // Not in progress (docking complete)
        });
    };
    SceneContainer.prototype.addNavpoint = function (navpoint, addToRoute) {
        // Add to visible nav points
        this.navpoints.push(navpoint);
        this.gameLogicManager.navigationManager.addNavpoint(navpoint);
        // And add to navpoint router?
        if (addToRoute) {
            this.gameLogicManager.navpointRouter.addToRoute(navpoint);
        }
    };
    /** @see LevelLoader.addBuoyAt */
    SceneContainer.prototype.addBuoyAt = function (targetPosition) {
        return this.levelLoader.addBuoyAt(targetPosition);
    };
    /** @see GameWorld.getGroundDepthAt */
    SceneContainer.prototype.getGroundDepthAt = function (xPosAbs, zPosAbs, terrain) {
        return this.world.getGroundDepthAt(xPosAbs, zPosAbs, terrain);
    };
    /** @see GameWorld.addVisibleBoundingBox */
    SceneContainer.prototype.addVisibleBoundingBox = function (object, color) {
        this.world.addVisibleBoundingBox(object, color);
    };
    SceneContainer.prototype.initializeAudio = function () {
        this.audioPlayer = new AudioPlayer_1.AudioPlayer("resources/audio/underwater-ambiencewav-14428.mp3", "audio/mp3");
        // Audio can only play after a user interaction: startGame() starts it.
        return Promise.resolve();
    };
    SceneContainer.prototype.onWindowResize = function () {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.rendererSize.width = window.innerWidth;
        this.rendererSize.height = window.innerHeight;
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.cockpitScene.updateSize(window.innerWidth, window.innerHeight);
        this.hud.updateSize(this.renderer.domElement.width, this.renderer.domElement.height);
    };
    return SceneContainer;
}());
exports.SceneContainer = SceneContainer;
//# sourceMappingURL=SceneContainer.js.map