import * as THREE from "three";

import { TextureData, IHeightMap, Size3Immutable } from "../../components/interfaces";

export class PerlinTexture implements TextureData {
  readonly material: THREE.Material;
  readonly imageData: ImageData;
  readonly imageDataArray: Uint8ClampedArray;
  readonly imageCanvas: HTMLCanvasElement;

  constructor(heightMap: IHeightMap, worldSize: Size3Immutable) {
    const textureData = PerlinTexture.generateTexture(heightMap);

    this.imageCanvas = textureData.imageCanvas;
    this.imageData = textureData.imageData;
    this.imageDataArray = textureData.imageDataArray;

    const texture = new THREE.CanvasTexture(textureData.imageCanvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    this.material = new THREE.MeshBasicMaterial({ map: texture });
  }

  /**
   * Generate the terrain texture (4x the height map resolution).
   *
   * Orientation: the texture is used as a (non flipped) DataTexture on a PlaneGeometry that
   * was rotated into the x-z plane. There, texture column c maps to grid x = c and texture
   * row r maps to grid z = (depthSegments - 1 - r). The pixels are written in exactly this
   * orientation, so the texture lines up with the geometry and with adjacent tiles.
   */
  public static generateTexture(heightMap: IHeightMap): TextureData {
    const width = heightMap.widthSegments;
    const depth = heightMap.depthSegments;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = depth;

    let context = canvas.getContext("2d");
    let imageData = context.createImageData(width, depth);
    let imageDataArray = imageData.data;

    // Generate first level pixel data from terrain data
    PerlinTexture.generateTexturePixelColor(heightMap, imageDataArray);
    context.putImageData(imageData, 0, 0);

    // Scaled 4x
    const scale = 4;
    const canvasScaled = document.createElement("canvas");
    canvasScaled.width = width * scale;
    canvasScaled.height = depth * scale;

    context = canvasScaled.getContext("2d");
    context.imageSmoothingEnabled = true;
    context.drawImage(canvas, 0, 0, canvasScaled.width, canvasScaled.height);

    imageData = context.getImageData(0, 0, canvasScaled.width, canvasScaled.height);
    imageDataArray = imageData.data;

    // Add a little bit of pixel noise
    PerlinTexture.addPixelNoise(imageDataArray);

    context.putImageData(imageData, 0, 0);

    return { imageData, imageDataArray, imageCanvas: canvasScaled };
  }

  /**
   * Create a sampler for height values at grid positions, also slightly outside the map.
   * Uses the height map's padded data (computed from the same noise field, so the values
   * match the adjacent tiles) if available. Otherwise the positions are clamped to the map.
   */
  private static makeHeightSampler(heightMap: IHeightMap): (x: number, z: number) => number {
    const width = heightMap.widthSegments;
    const depth = heightMap.depthSegments;
    const padding = heightMap.paddedData ? heightMap.padding ?? 0 : 0;
    const paddedWidth = width + 2 * padding;
    const source = heightMap.paddedData ?? heightMap.data;
    return (x: number, z: number): number => {
      const px = Math.max(-padding, Math.min(width - 1 + padding, x)) + padding;
      const pz = Math.max(-padding, Math.min(depth - 1 + padding, z)) + padding;
      return source[pz * paddedWidth + px];
    };
  }

  private static generateTexturePixelColor(heightMap: IHeightMap, imageDataArray: Uint8ClampedArray) {
    const width = heightMap.widthSegments;
    const depth = heightMap.depthSegments;
    const heightAt = PerlinTexture.makeHeightSampler(heightMap);
    const sun = new THREE.Vector3(1, 1, 1);
    sun.normalize();
    const vector3: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    let shade: number;
    const baseColor = [96, 32, 0];
    // const baseColor = [82, 82, 132];

    for (let row = 0; row < depth; row++) {
      // Texture row -> grid z (see orientation note in generateTexture)
      const z = depth - 1 - row;
      for (let x = 0; x < width; x++) {
        const i = (row * width + x) * 4;
        const h = heightAt(x, z);

        vector3.x = heightAt(x - 2, z) - heightAt(x + 2, z);
        vector3.y = 2;
        vector3.z = heightAt(x, z - 2) - heightAt(x, z + 2);
        vector3.normalize();

        shade = vector3.dot(sun);

        imageDataArray[i] = (baseColor[0] + shade * 64) * (0.5 + h * 0.007);
        imageDataArray[i + 1] = (baseColor[1] + shade * 96) * (0.5 + h * 0.007);
        imageDataArray[i + 2] = (baseColor[2] + shade * 124) * (0.5 + h * 0.007);
        imageDataArray[i + 3] = 255;
      }
    }
  }

  // private static lerpColorByDepth(
  //   data: Float32Array | Uint8Array,
  //   imageDataArray: Uint8ClampedArray,
  //   width: number,
  //   depth: number,
  //   minHeightValue: number,
  //   worldHeight: number
  // ) {
  //   // const sun = new THREE.Vector3(1, 1, 1);
  //   // sun.normalize();
  //   const vector3: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  //   let heightValue: number;
  //   let shade: number;
  //   let minShade = Number.MAX_VALUE;
  //   let maxShade = Number.MIN_VALUE;
  //   for (let i = 0, j = 0, l = imageDataArray.length; i < l; i += 4, j++) {
  //     // vector3.x = data[j - 2] - data[j + 2];
  //     // vector3.y = 2;
  //     // vector3.z = data[j - width * 2] - data[j + width * 2];
  //     // vector3.normalize();
  //     heightValue = data[data.length - 1 - j];
  //     // heightValue = data[Math.floor(j * width) + (j % width)] - minHeightValue;

  //     // shade = vector3.dot(sun);
  //     shade = heightValue / worldHeight;
  //     if (i < 20 || (i > 100 && i < 200)) {
  //       console.log("i", i, "worldHeight", worldHeight, "heightValue", heightValue, "shade", shade);
  //     }
  //     if (Number.isNaN(shade)) {
  //       console.log("SHADE IS NOT A NUMBER i", i, "worldHeight", worldHeight, "heightValue", heightValue, "shade", shade);
  //     } else {
  //       minShade = Math.min(minShade, shade);
  //       maxShade = Math.max(maxShade, shade);
  //     }

  //     // imageDataArray[i] = (96 + shade * 128) * (0.5 + data[j] * 0.007);
  //     // imageDataArray[i + 1] = (32 + shade * 96) * (0.5 + data[j] * 0.007);
  //     // imageDataArray[i + 2] = shade * 96 * (0.5 + data[j] * 0.007);
  //     // imageDataArray[i + 3] = 255;

  //     // imageDataArray[i] = imageDataArray[i] * shade;
  //     // imageDataArray[i + 1] = imageDataArray[i + 1] * shade;
  //     // imageDataArray[i + 2] = imageDataArray[i + 2] * shade;
  //     imageDataArray[i] = 255 * shade;
  //     imageDataArray[i + 1] = 255 * shade;
  //     imageDataArray[i + 2] = 255 * shade;
  //     // imageDataArray[i + 3] = 255;
  //   }
  //   console.log("minShade", minShade, "maxShade", maxShade);
  // }

  private static addPixelNoise(imageDataArray: Uint8ClampedArray) {
    // Add a little bit of pixel noise
    for (let i = 0, l = imageDataArray.length; i < l; i += 4) {
      const v = ~~(Math.random() * 5);

      imageDataArray[i] += v;
      imageDataArray[i + 1] += v;
      imageDataArray[i + 2] += v;
    }
  }
}
