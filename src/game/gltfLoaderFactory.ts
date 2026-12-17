import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const DEFAULT_DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

export interface ConfiguredGltfLoader {
  loader: GLTFLoader;
  draco: DRACOLoader;
  dispose: () => void;
}

let meshoptReadyPromise: Promise<void> | null = null;

/**
 * Ensures the Meshopt WASM/JS decoder is initialized once and shared across all GLB loads.
 */
export function ensureMeshoptDecoderReady(): Promise<void> {
  if (!meshoptReadyPromise) {
    meshoptReadyPromise = Promise.resolve(MeshoptDecoder.ready).then(() => undefined);
  }
  return meshoptReadyPromise;
}

/**
 * Synchronous factory returning a GLTFLoader pre-configured with both DRACOLoader and MeshoptDecoder.
 * Callers loading Meshopt-compressed GLBs should prefer `createGltfLoaderAsync()` or await `ensureMeshoptDecoderReady()`.
 */
export function createConfiguredGltfLoader(
  dracoDecoderPath: string = DEFAULT_DRACO_DECODER_PATH
): ConfiguredGltfLoader {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(dracoDecoderPath);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    draco.dispose();
  };

  return { loader, draco, dispose };
}

/**
 * Async factory that awaits MeshoptDecoder readiness before returning a fully configured GLTFLoader.
 */
export async function createConfiguredGltfLoaderAsync(
  dracoDecoderPath: string = DEFAULT_DRACO_DECODER_PATH
): Promise<ConfiguredGltfLoader> {
  await ensureMeshoptDecoderReady();
  return createConfiguredGltfLoader(dracoDecoderPath);
}
