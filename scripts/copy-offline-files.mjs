// Copies face tracking and the Draco decoder from node_modules into public/, so the app
// (and the Android build in particular) does not need the internet for them.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const sources = {
  'node_modules/@mediapipe/face_mesh': 'public/mediapipe/face_mesh',
  'node_modules/@mediapipe/camera_utils': 'public/mediapipe/camera_utils',
  'node_modules/@mediapipe/drawing_utils': 'public/mediapipe/drawing_utils',
  'node_modules/three/examples/jsm/libs/draco/gltf': 'public/draco',
};
const skip = /\.d\.ts$|^package\.json$|^README\.md$|encoder/;

for (const [from, to] of Object.entries(sources)) {
  mkdirSync(join(root, to), { recursive: true });
  for (const file of readdirSync(join(root, from))) {
    if (!skip.test(file)) {
      cpSync(join(root, from, file), join(root, to, file));
    }
  }
}
