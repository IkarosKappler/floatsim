/**
 * Test page: cutscene (shutter) shader (dist/tests/cutscene_test.html).
 *
 * The GLSL code is read from the <script id="vertexShader"> and <script id="fragmentShader">
 * tags of the HTML page; the uniforms can be changed in the Tweakpane.
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import Stats from "three/examples/jsm/libs/stats.module.js";
import * as TweakPane from "tweakpane";

globalThis.addEventListener("load", () => {
  const scene = new THREE.Scene();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.autoClear = false;

  scene.background = new THREE.Color(0.75, 0.86, 0.86);
  scene.fog = new THREE.FogExp2(0x021a38, 0.0051);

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

  const tweakParams = {
    shutter_color: 0x001828,
    shutter_amount: 0.5,
    canvas_width: 180,
    canvas_height: 180,
    direction_h_ltr: true,
    direction_v_ttb: true
  };

  //--- BEGIN--- Create Cutscene Shader (TEST)
  const vertShader = document.getElementById("vertexShader").innerHTML;
  const fragShader = document.getElementById("fragmentShader").innerHTML;
  const textureImage = new THREE.TextureLoader().load("../resources/img/cockpit-nasa.png");
  const uniforms = {
    u_shutter_color: { value: new THREE.Color(tweakParams.shutter_color) },
    u_canvas_width: { value: tweakParams.canvas_width },
    u_canvas_height: { value: tweakParams.canvas_height },
    u_use_texture: { value: true },
    u_direction_h_ltr: { value: tweakParams.direction_h_ltr },
    u_direction_v_ttb: { value: tweakParams.direction_v_ttb },
    u_shutter_amount: { value: tweakParams.shutter_amount },
    u_texture: { value: textureImage }
  };
  const cutsceneMaterial = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertShader,
    fragmentShader: fragShader,
    transparent: true
  });
  //--- END--- Create Cutscene Shader (TEST)

  const planeMesh = new THREE.Mesh(new THREE.BoxGeometry(100, 1, 100, 1, 1, 1), cutsceneMaterial);
  scene.add(planeMesh);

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
  orbitControls.target.copy(planeMesh.position);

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

  // Uniform values are read on every render, so changing `value` is enough.
  const pane = new TweakPane.Pane();
  pane.addInput(tweakParams, "canvas_width", { min: 1, max: 1000 }).on("change", ev => {
    uniforms.u_canvas_width.value = ev.value;
  });
  pane.addInput(tweakParams, "canvas_height", { min: 1, max: 1000 }).on("change", ev => {
    uniforms.u_canvas_height.value = ev.value;
  });
  pane.addInput(tweakParams, "shutter_amount", { min: 0.0, max: 1.0 }).on("change", ev => {
    uniforms.u_shutter_amount.value = ev.value;
  });
  pane.addInput(tweakParams, "direction_h_ltr").on("change", ev => {
    uniforms.u_direction_h_ltr.value = ev.value;
  });
  pane.addInput(tweakParams, "direction_v_ttb").on("change", ev => {
    uniforms.u_direction_v_ttb.value = ev.value;
  });
  pane.addInput(tweakParams, "shutter_color", { view: "color" }).on("change", ev => {
    uniforms.u_shutter_color.value = new THREE.Color(ev.value);
  });
});
