/**
 * The sand/ripple detail textures of the sea floor (see seabed_detail.glsl.ts).
 *
 * The textures are loaded once; all terrain tiles share the same uniform objects, so a
 * change of a value (or the textures finishing to load) applies to every tile.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import * as THREE from "three";

export class SeabedDetailTextures {
  /** Folder of the textures, relative to the page. Change it before the first use (test pages live in a sub folder). */
  static basePath: string = "resources/img/textures/seabed-ripples/";

  private static sharedUniforms: Record<string, THREE.IUniform> | null = null;

  /** The uniforms for the detail shader (loads the textures on the first call). */
  static getUniforms(): Record<string, THREE.IUniform> {
    if (!SeabedDetailTextures.sharedUniforms) {
      SeabedDetailTextures.sharedUniforms = SeabedDetailTextures.createUniforms();
    }
    return SeabedDetailTextures.sharedUniforms;
  }

  /**
   * Set the world y range of the sea floor for the depth gradient: the lowest possible
   * point gets the dark factor, the highest the light one.
   */
  static setHeightRange(minY: number, maxY: number) {
    const uniforms = SeabedDetailTextures.getUniforms();
    uniforms.u_detail_height_min.value = minY;
    uniforms.u_detail_height_max.value = maxY;
  }

  private static createUniforms(): Record<string, THREE.IUniform> {
    const uniforms: Record<string, THREE.IUniform> = {
      u_detail_color: { value: null },
      u_detail_normal: { value: null },
      u_detail_ready: { value: 0.0 },
      u_detail_scale: { value: 16.0 },
      u_detail_color_amount: { value: 0.55 },
      u_detail_normal_strength: { value: 0.5 },
      u_detail_fade_near: { value: 40.0 },
      u_detail_fade_far: { value: 180.0 },
      // Same direction as the scene's directional light (see GameWorld)
      u_detail_light_dir: { value: new THREE.Vector3(100, 100, 50).normalize() },
      u_detail_mean_color: { value: new THREE.Color(0.8, 0.72, 0.58) },
      // Depth gradient (off until setHeightRange is called)
      u_detail_height_min: { value: 0.0 },
      u_detail_height_max: { value: 0.0 },
      u_detail_height_dark: { value: 0.01 }, //0.55 },
      u_detail_height_light: { value: 2.5 } // 1.35 }
    };

    const loader = new THREE.TextureLoader();
    const load = (file: string): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        loader.load(
          SeabedDetailTextures.basePath + file,
          (texture: THREE.Texture) => {
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.anisotropy = 8; // Clamped to the GPU's maximum by three.js
            resolve(texture);
          },
          undefined,
          reject
        );
      });

    Promise.all([load("seabed-color.jpeg"), load("seabed-normal.jpeg")])
      .then(([color, normal]) => {
        uniforms.u_detail_color.value = color;
        uniforms.u_detail_normal.value = normal;
        uniforms.u_detail_mean_color.value = SeabedDetailTextures.averageColor(color.image);
        uniforms.u_detail_ready.value = 1.0;
      })
      .catch((error: any) => {
        // The sea floor still works without the detail.
        console.warn("[SeabedDetailTextures] Failed to load the sea floor detail textures.", error);
      });

    return uniforms;
  }

  /** The average color of an image (averaged over a 32x32 downscaled copy). */
  private static averageColor(image: CanvasImageSource): THREE.Color {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, size, size);
    const data = context.getImageData(0, 0, size, size).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const count = 255 * size * size;
    return new THREE.Color(r / count, g / count, b / count);
  }
}
