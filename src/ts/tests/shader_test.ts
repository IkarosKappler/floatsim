/**
 * Test page for the water/caustic shader (dist/tests/shader_test_fancy.html and shader_test_water.html).
 *
 * Both pages share this script; they differ only in their inline GLSL code, which is read from
 * the <script> tags with the ids vertexShader-pars, vertexShader, fragmentShader-pars and fragmentShader,
 * and injected into a MeshBasicMaterial (see onBeforeCompile).
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import Stats from "three/examples/jsm/libs/stats.module.js";
import { PerlinHeightMap } from "../utils/math/PerlinHeightMap";
import { PerlinTerrain } from "../components/environment/PerlinTerrain";
import { PerlinTexture } from "../utils/texture/PerlinTexture";
import { SeabedDetailTextures } from "../utils/texture/SeabedDetailTextures";

// This page lives in dist/tests/
SeabedDetailTextures.basePath = "../resources/img/textures/seabed-ripples/";

globalThis.addEventListener("load", () => {
  // This page has its own clock (it is not part of the game loop).
  const clock = new THREE.Clock();
  const scene = new THREE.Scene();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.autoClear = false;

  scene.background = new THREE.Color(0.75, 0.86, 0.86);
  const fog = new THREE.FogExp2(0x021a38, 0.0051);
  scene.fog = fog;

  renderer.setSize(window.innerWidth, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 10000);
  camera.position.set(75, 75, 75);
  camera.lookAt(0, 0, 0);
  document.body.appendChild(renderer.domElement);

  const pointLight = new THREE.PointLight(0xffffff);
  pointLight.position.set(10, 50, 130);
  scene.add(pointLight);

  scene.add(new THREE.GridHelper(90, 9, 0xff0000, 0xe8e8e8));
  const axesHelper = new THREE.AxesHelper(50);
  axesHelper.position.y -= 0.1; // The axis helper should not intefere with the grid helper
  scene.add(axesHelper);

  //--- BEGIN--- Create Water Shader (TEST)
  const vertShader_pars = document.getElementById("vertexShader-pars").innerHTML;
  const vertShader = document.getElementById("vertexShader").innerHTML;
  const fragShader_pars = document.getElementById("fragmentShader-pars").innerHTML;
  const fragShader = document.getElementById("fragmentShader").innerHTML;

  //---BEGIN--- Terrain Generation
  const zStartOffset = 80.0;
  const heightMap = new PerlinHeightMap(256, 256, { iterations: 4, quality: 1.5 });
  const terrainSize = { width: 2048.0, depth: 2048.0, height: 10.0 };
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
  const baseTexture = new PerlinTexture(heightMap, terrainSize);
  const terrain = new PerlinTerrain(heightMap, terrainBounds, baseTexture);
  terrain.mesh.position.y = -zStartOffset;
  terrain.mesh.scale.set(0.1, 0.1, 0.1);
  scene.add(terrain.mesh);
  //---END--- Terrain Generation

  const imageData = baseTexture.imageData;
  const dTex = new THREE.DataTexture(imageData.data, imageData.width, imageData.height, THREE.RGBAFormat);
  dTex.needsUpdate = true;

  // Custom uniforms; they are passed to the shader by reference in onBeforeCompile,
  // so changing their values later takes effect.
  const uniforms: Record<string, THREE.IUniform> = {
    u_zoom: { value: 0.5 },
    u_speed: { value: 0.4 },
    u_bright: { value: 32.0 },
    u_intensity: { value: 0.5 },
    u_time: { value: 0.0 },
    u_texture: { value: dTex },
    u_effect_color: { value: new THREE.Vector4(0.29, 0.75, 0.89) }
  };
  const waterMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    fog: true,
    map: dTex
  });
  // How to pass uniforms to a custom shader:
  //    see https://medium.com/@pailhead011/extending-three-js-materials-with-glsl-78ea7bbb9270
  //    and https://threejs.org/examples/webgl_materials_modified
  waterMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <clipping_planes_pars_fragment>",
        ["#include <clipping_planes_pars_fragment>", fragShader_pars].join("\n")
      )
      .replace("#include <dithering_fragment>", ["#include <dithering_fragment>", fragShader].join("\n"));

    shader.vertexShader = shader.vertexShader
      .replace("#include <clipping_planes_pars_vertex>", ["#include <clipping_planes_pars_vertex>", vertShader_pars].join("\n"))
      .replace("#include <fog_vertex>", ["#include <fog_vertex>", vertShader].join("\n"));
  };
  //--- END--- Create Water Shader (TEST)

  const cube = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), waterMaterial);
  cube.position.set(12, 12, 12);
  scene.add(cube);

  const orbitControls = new OrbitControls(camera, renderer.domElement);
  // Always move the point light with the camera. Looks much better ;)
  const updateCameraLight = () => {
    pointLight.position.copy(camera.position);
  };
  orbitControls.addEventListener("change", updateCameraLight);
  updateCameraLight();
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 1.0;
  orbitControls.enableZoom = true;
  orbitControls.target.copy(cube.position);

  const stats = Stats();
  document.body.appendChild(stats.dom);

  const render = () => {
    const elapsedTime = clock.getElapsedTime();
    stats.update();
    orbitControls.update();
    cube.rotation.x += 0.01;
    cube.rotation.y += 0.005;
    uniforms.u_time.value = elapsedTime;
    terrain.causticShaderMaterial.update(elapsedTime, fog.color);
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
});
