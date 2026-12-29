/**
 * @author  Ikaros Kappler
 * @date    2023-03-07
 * @version 1.0.0
 */

import type preact from "preact";
import type axios from "axios";
import { SceneContainer } from "./components/SceneContainer";
import { FrontendUI } from "./dom/frontend/FrontendUI";
import { KeyHandler } from "./io/KeyHandler";
import { gup } from "./utils/gup";
import { Params } from "./utils/Params";

import * as TweakPane from "tweakpane";
import { IGlobalLibs } from "./components/interfaces";
import { MediaStorage } from "./io/MediaStorage";

console.log("Main script starting ...");
globalThis.addEventListener("load", () => {
  console.log("[main] Initializing");

  const preactLib = globalThis["preact"] as typeof preact;
  const axiosLib = globalThis["axios"] as typeof axios;

  console.log("[main] preact", preactLib);
  const globalLibs: IGlobalLibs = {
    preact: preactLib,
    axios: axiosLib
  };
  // The globalLibs will be used by the MediaStorage singleton
  MediaStorage.globalLibs = globalLibs;
  console.log("[main] globalLibs", globalLibs);

  const GUP: Record<string, string> = gup();
  const params: Params = new Params(GUP);

  console.log("SceneContainer", SceneContainer);
  const sceneContainer = new SceneContainer(params);

  const frontendUI = new FrontendUI(sceneContainer, globalLibs, params);
  console.log("frontendUI", frontendUI);

  console.log(TweakPane);
  const pane = new window["Tweakpane"].Pane({ title: "Params" }) as TweakPane.Pane;
  // Submarine speed (set speed via W/S, scale 0..10, negative = reverse)
  const speedFolder = pane.addFolder({ title: "Speed" });
  speedFolder.addMonitor(sceneContainer.controls, "setSpeed", { label: "set speed", format: (v: number) => v.toFixed(0) });
  speedFolder.addMonitor(sceneContainer.controls, "currentSpeed", { label: "speed", format: (v: number) => v.toFixed(1) });
  speedFolder.addMonitor(sceneContainer.controls, "currentSpeed", { label: "speed graph", view: "graph", min: -3, max: 12 });
  speedFolder.expanded = false;
  const sonar = pane.addFolder({ title: "Sonar" });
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
  const hud = pane.addFolder({ title: "HUD" });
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
    .on("change", (ev: TweakPane.TpChangeEvent<number>) => {
      sceneContainer.camera.fov = ev.value;
      sceneContainer.camera.updateProjectionMatrix();
    });
  hud
    .addInput(sceneContainer.tweakParams, "fogDensity", {
      min: 0.0,
      max: 0.015
    })
    .on("change", (ev: TweakPane.TpChangeEvent<number>) => {
      (sceneContainer.scene.fog as THREE.FogExp2).density = ev.value;
    });
  hud
    .addInput(sceneContainer.hudData, "batteryCharge", {
      min: 0.0,
      max: 1.0
    })
    .on("change", (ev: TweakPane.TpChangeEvent<number>) => {
      // console.log(" batteryCharge changed: " + JSON.stringify(ev.value));
    });
  hud.addInput(sceneContainer.hudData, "isBatteryDamaged");
  hud.addInput(sceneContainer.hudData, "isThermometerDamaged");
  hud.addInput(sceneContainer.hudData, "isDockingPossible");
  hud.addInput(sceneContainer.hudData, "isRadiationDanger");
  hud.addInput(sceneContainer.hudData, "isCorrosionDanger");
  hud.expanded = false;

  const keyHandler = new KeyHandler({ element: document.body, trackAll: false });
  keyHandler
    .down("h", (e: KeyboardEvent) => {
      const curNavPoint = sceneContainer.gameLogicManager.navpointRouter.getCurrentNavpoint();
      if (curNavPoint) {
        sceneContainer.messageBox.showMessage(`Your next nav point is ${curNavPoint.label}.`);
      } else {
        sceneContainer.messageBox.showMessage(`There is no next nav point.`);
      }
    })
    .down("o", (e: KeyboardEvent) => {
      sceneContainer.tweakParams.sonarEnabled = !sceneContainer.tweakParams.sonarEnabled;
      pane.refresh();
      sceneContainer.messageBox.showMessage(`Sonar ${sceneContainer.tweakParams.sonarEnabled ? "on" : "off"}.`);
    })
    .down("p", (e: KeyboardEvent) => {
      console.log("[main] Pausing/unpausing game");
      sceneContainer.togglePause();
    })
    .down("n", (e: KeyboardEvent) => {
      console.log("[main] Toggle next nav point");
      sceneContainer.gameLogicManager.navpointRouter.toggleNextRoutePoint();
    })
    .down("k", (e: KeyboardEvent) => {
      console.log("[main] Trying to dock");
      if (sceneContainer.hudData.isDockingPossible) {
        sceneContainer.messageBox.showMessage(`Initializing docking sequence ...`);
        sceneContainer.initializDockingSequence();
      } else {
        sceneContainer.messageBox.showMessage(`Docking is currently not possible.`);
      }
    });

  sceneContainer.gameListeners.gameRunningListeners.add((isGameRunning: boolean, isGamePaused: boolean) => {
    console.log("[main] Game paused?", isGamePaused);
  });

  sceneContainer.initializGame().then(() => {
    if (params.getBoolean("isDocked", false)) {
      console.log("Docking as requested by params.");
      sceneContainer.initializDockingSequence();
    }
  });
});
