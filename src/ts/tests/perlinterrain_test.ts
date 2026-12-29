/**
 * Test page: Perlin terrain generation (dist/tests/perlinterrain_test.html).
 *
 * Builds two adjacent terrain tiles from the Perlin height map; iterations, quality and
 * the y offset can be changed in the Tweakpane.
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import Stats from "three/examples/jsm/libs/stats.module.js";
import * as TweakPane from "tweakpane";
import { PerlinHeightMap } from "../utils/math/PerlinHeightMap";
import { PerlinTerrain } from "../components/environment/PerlinTerrain";
import { PerlinTexture } from "../utils/texture/PerlinTexture";
import { bounds2size } from "../utils/Helpers";

globalThis.addEventListener("load", () => {
  const scene = new THREE.Scene();

  const tweakParams = {
    iterations: 4,
    quality: 2.5,
    // Offset of the tiles along the y (=z) axis, in tiles
    y: 0.0,
    useHeightMapTexture: true
  };

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.autoClear = false;

  scene.background = new THREE.Color(0.75, 0.86, 0.86);
  scene.fog = new THREE.FogExp2(0x021a38, 0.0051 / 4);

  renderer.setSize(window.innerWidth, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 10000);
  camera.position.set(75, 75, 75);
  camera.lookAt(0, 0, 0);
  document.body.appendChild(renderer.domElement);

  // Lights
  const pointLight = new THREE.PointLight(0xffffff);
  pointLight.position.set(10, 50, 130);
  scene.add(pointLight);
  scene.add(new THREE.AmbientLight(0x888888));
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
  directionalLight.position.set(20, -100, 15);
  scene.add(directionalLight);

  // Helpers
  scene.add(new THREE.GridHelper(90, 9, 0xff0000, 0xe8e8e8));
  const axesHelper = new THREE.AxesHelper(50);
  axesHelper.position.y -= 0.1; // The axis helper should not intefere with the grid helper
  scene.add(axesHelper);

  //---BEGIN--- Terrain Generation
  const planeMaterial = new THREE.MeshPhongMaterial({ color: 0x00ff00 });
  const terrainSize = { width: 20, depth: 20, height: 5.0 };
  const terrainCenter = new THREE.Vector3(0, 0, 0);
  const terrainBounds = new THREE.Box3(
    new THREE.Vector3(
      terrainCenter.x - terrainSize.width / 2.0,
      terrainCenter.y - terrainSize.height / 2.0,
      terrainCenter.z - terrainSize.depth / 2.0
    ),
    new THREE.Vector3(
      terrainCenter.x + terrainSize.width / 2.0,
      terrainCenter.y + terrainSize.height / 2.0,
      terrainCenter.z + terrainSize.depth / 2.0
    )
  );
  const worldSize = bounds2size(terrainBounds);
  const segments = 256;
  let meshes: Array<THREE.Object3D> = [];

  /**
   * Build the terrain tile at the given tile offset. The height map offset is counted in
   * grid cells; adjacent tiles are (segments - 1) cells apart (they share their edge vertices).
   */
  const rebuildTerrainAt = (tileX: number, tileY: number) => {
    const heightMap = new PerlinHeightMap(segments, segments, {
      iterations: tweakParams.iterations,
      quality: tweakParams.quality,
      offset: { x: tileX * (segments - 1), y: Math.round((tileY + tweakParams.y) * (segments - 1)) }
    });
    heightMap.bilinearSmoothstep(2);

    const geometry = PerlinTerrain.heightMapToPlaneGeometry(heightMap, worldSize);
    const perlinTexture = new PerlinTexture(heightMap, worldSize);
    const material = new THREE.MeshPhongMaterial({ color: 0x00ff00, map: new THREE.CanvasTexture(perlinTexture.imageCanvas) });
    const mesh = new THREE.Mesh(geometry, tweakParams.useHeightMapTexture ? material : planeMaterial);
    mesh.position.set(tileX * terrainSize.width, -terrainSize.height / 2.0, tileY * terrainSize.depth);
    scene.add(mesh);
    meshes.push(mesh);

    const visibleBox = new THREE.Mesh(new THREE.BoxGeometry(terrainSize.width, terrainSize.height, terrainSize.depth));
    visibleBox.position.copy(terrainCenter);
    const boxHelper = new THREE.BoxHelper(visibleBox);
    scene.add(boxHelper);
    meshes.push(boxHelper);
  };
  const rebuildTerrain = () => {
    meshes.forEach(mesh => scene.remove(mesh));
    meshes = [];
    rebuildTerrainAt(0, 0);
    rebuildTerrainAt(0, 1);
  };
  rebuildTerrain();
  //---END--- Terrain Generation

  const orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 1.0;
  orbitControls.enableZoom = true;
  orbitControls.target.set(0, 0, 0);

  const stats = Stats();
  document.body.appendChild(stats.dom);

  const render = () => {
    stats.update();
    orbitControls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(render);
  };
  render();

  const onWindowResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  onWindowResize();
  window.addEventListener("resize", onWindowResize);

  const pane = new TweakPane.Pane();
  pane.addInput(tweakParams, "y", { min: -1.0, max: 1.0 });
  pane.addInput(tweakParams, "iterations", { min: 1, max: 10, step: 1 });
  pane.addInput(tweakParams, "quality", { min: 0.0, max: 5.0 });
  pane.addInput(tweakParams, "useHeightMapTexture", {});
  pane.on("change", () => rebuildTerrain());
});
