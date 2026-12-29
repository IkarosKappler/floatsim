"use strict";
/**
 * @author  Ikaros Kappler
 * @date    2023-03-07
 * @version 1.0.0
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
var SceneContainer_1 = require("./components/SceneContainer");
var FrontendUI_1 = require("./dom/frontend/FrontendUI");
var KeyHandler_1 = require("./io/KeyHandler");
var gup_1 = require("./utils/gup");
var Params_1 = require("./utils/Params");
var TweakPane = __importStar(require("tweakpane"));
var MediaStorage_1 = require("./io/MediaStorage");
console.log("Main script starting ...");
globalThis.addEventListener("load", function () {
    console.log("[main] Initializing");
    var preactLib = globalThis["preact"];
    var axiosLib = globalThis["axios"];
    console.log("[main] preact", preactLib);
    var globalLibs = {
        preact: preactLib,
        axios: axiosLib
    };
    // The globalLibs will be used by the MediaStorage singleton
    MediaStorage_1.MediaStorage.globalLibs = globalLibs;
    console.log("[main] globalLibs", globalLibs);
    var GUP = (0, gup_1.gup)();
    var params = new Params_1.Params(GUP);
    console.log("SceneContainer", SceneContainer_1.SceneContainer);
    var sceneContainer = new SceneContainer_1.SceneContainer(params);
    var frontendUI = new FrontendUI_1.FrontendUI(sceneContainer, globalLibs, params);
    console.log("frontendUI", frontendUI);
    console.log(TweakPane);
    var pane = new window["Tweakpane"].Pane({ title: "Params" });
    // Submarine speed (set speed via W/S, scale 0..10, negative = reverse)
    var speedFolder = pane.addFolder({ title: "Speed" });
    speedFolder.addMonitor(sceneContainer.controls, "setSpeed", { label: "set speed", format: function (v) { return v.toFixed(0); } });
    speedFolder.addMonitor(sceneContainer.controls, "currentSpeed", { label: "speed", format: function (v) { return v.toFixed(1); } });
    speedFolder.addMonitor(sceneContainer.controls, "currentSpeed", { label: "speed graph", view: "graph", min: -3, max: 12 });
    speedFolder.expanded = false;
    var sonar = pane.addFolder({ title: "Sonar" });
    sonar.addInput(sceneContainer.tweakParams, "sonarX", {
        min: -350,
        max: 350
    });
    sonar.addInput(sceneContainer.tweakParams, "sonarY", {
        min: -350,
        max: 350
    });
    sonar.addInput(sceneContainer.tweakParams, "sonarZ", {
        min: -150,
        max: 150
    });
    sonar.addInput(sceneContainer.tweakParams, "sonarEnabled", { label: "sonar on" });
    sonar.addInput(sceneContainer.tweakParams, "sonarRange", { label: "range", min: 25, max: 1000, step: 5 });
    sonar.addInput(sceneContainer.tweakParams, "sonarDensity", { label: "density", min: 4, max: 128, step: 1 });
    sonar.addInput(sceneContainer.tweakParams, "sonarMode", { label: "mode", options: { sweep: "sweep", ping: "ping" } });
    sonar.addInput(sceneContainer.tweakParams, "sonarSweepTime", { label: "sweep time (s)", min: 0.0, max: 10.0, step: 0.1 });
    sonar.addInput(sceneContainer.tweakParams, "sonarPingTime", { label: "ping time (s)", min: 0.0, max: 10.0, step: 0.1 });
    sonar.expanded = false;
    var hud = pane.addFolder({ title: "HUD" });
    hud.addInput(sceneContainer.tweakParams, "compassZ", {
        min: -150,
        max: 150
    });
    hud.addInput(sceneContainer.tweakParams, "isRendering");
    hud.addInput(sceneContainer.tweakParams, "highlightHudFragments");
    hud.addInput(sceneContainer.tweakParams, "cutsceneShutterValue", {
        min: 0.0,
        max: 1.0
    });
    hud.addInput(sceneContainer.tweakParams, "fontSize", {
        min: 7.0,
        max: 22.0
    });
    hud.addInput(sceneContainer.tweakParams, "lineHeight", {
        min: 7.0,
        max: 22.0
    });
    hud
        .addInput(sceneContainer.tweakParams, "cameraFov", {
        min: 10.0,
        max: 90.0
    })
        .on("change", function (ev) {
        sceneContainer.camera.fov = ev.value;
        sceneContainer.camera.updateProjectionMatrix();
    });
    hud
        .addInput(sceneContainer.tweakParams, "fogDensity", {
        min: 0.0,
        max: 0.015
    })
        .on("change", function (ev) {
        sceneContainer.scene.fog.density = ev.value;
    });
    hud
        .addInput(sceneContainer.hudData, "batteryCharge", {
        min: 0.0,
        max: 1.0
    })
        .on("change", function (ev) {
        // console.log(" batteryCharge changed: " + JSON.stringify(ev.value));
    });
    hud.addInput(sceneContainer.hudData, "isBatteryDamaged");
    hud.addInput(sceneContainer.hudData, "isThermometerDamaged");
    hud.addInput(sceneContainer.hudData, "isDockingPossible");
    hud.addInput(sceneContainer.hudData, "isRadiationDanger");
    hud.addInput(sceneContainer.hudData, "isCorrosionDanger");
    hud.expanded = false;
    var keyHandler = new KeyHandler_1.KeyHandler({ element: document.body, trackAll: false });
    keyHandler
        .down("h", function (e) {
        var curNavPoint = sceneContainer.gameLogicManager.navpointRouter.getCurrentNavpoint();
        if (curNavPoint) {
            sceneContainer.messageBox.showMessage("Your next nav point is ".concat(curNavPoint.label, "."));
        }
        else {
            sceneContainer.messageBox.showMessage("There is no next nav point.");
        }
    })
        .down("o", function (e) {
        sceneContainer.tweakParams.sonarEnabled = !sceneContainer.tweakParams.sonarEnabled;
        pane.refresh();
        sceneContainer.messageBox.showMessage("Sonar ".concat(sceneContainer.tweakParams.sonarEnabled ? "on" : "off", "."));
    })
        .down("p", function (e) {
        console.log("[main] Pausing/unpausing game");
        sceneContainer.togglePause();
    })
        .down("n", function (e) {
        console.log("[main] Toggle next nav point");
        sceneContainer.gameLogicManager.navpointRouter.toggleNextRoutePoint();
    })
        .down("k", function (e) {
        console.log("[main] Trying to dock");
        if (sceneContainer.hudData.isDockingPossible) {
            sceneContainer.messageBox.showMessage("Initializing docking sequence ...");
            sceneContainer.initializDockingSequence();
        }
        else {
            sceneContainer.messageBox.showMessage("Docking is currently not possible.");
        }
    });
    sceneContainer.gameListeners.gameRunningListeners.add(function (isGameRunning, isGamePaused) {
        console.log("[main] Game paused?", isGamePaused);
    });
    sceneContainer.initializGame().then(function () {
        if (params.getBoolean("isDocked", false)) {
            console.log("Docking as requested by params.");
            sceneContainer.initializDockingSequence();
        }
    });
});
//# sourceMappingURL=main.js.map