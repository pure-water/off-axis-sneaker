export interface HeadPose {
  x: number;
  y: number;
  z: number;
}

/** What the webcam sees: face centre and eye span, as fractions of the image. */
export interface FaceMeasurement {
  x: number;
  y: number;
  /** Inner eye-corner distance plus half the outer one. Doubles when the head is twice as close. */
  eyeSpan: number;
}

export function measureFace(landmarks: { x: number; y: number }[] | undefined): FaceMeasurement | null {
  if (!landmarks || landmarks.length < 468) {
    return null;
  }

  const leftEyeInner = landmarks[133];
  const rightEyeInner = landmarks[362];
  const noseTip = landmarks[1];
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];

  const innerDist = Math.hypot(rightEyeInner.x - leftEyeInner.x, rightEyeInner.y - leftEyeInner.y);
  const outerDist = Math.hypot(rightEyeOuter.x - leftEyeOuter.x, rightEyeOuter.y - leftEyeOuter.y);

  return {
    x: (leftEyeInner.x + rightEyeInner.x + noseTip.x) / 3,
    y: (leftEyeInner.y + rightEyeInner.y + noseTip.y) / 3,
    eyeSpan: innerDist + outerDist * 0.5,
  };
}

/**
 * The eye span expected at a distance when calibration has not measured it: an average face
 * (3.2 cm between inner eye corners, 9 cm between outer) seen by a webcam with a 65 degree view.
 */
export function estimateEyeSpan(distanceCm: number): number {
  const faceCm = 3.2 + 9 * 0.5;
  const imageWidthCm = 2 * distanceCm * Math.tan((65 / 2) * (Math.PI / 180));
  return faceCm / imageWidthCm;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class HeadPoseTracker {
  private smoothed: FaceMeasurement | null = null;
  private faceVisible = false;
  private smoothingFactor: number;

  constructor(smoothingFactor: number = 0.3) {
    this.smoothingFactor = clamp(smoothingFactor, 0.1, 0.9);
  }

  /**
   * Smooths a measurement into a head pose. referenceEyeSpan is the eye span at the calibrated
   * viewing distance, so z is 1 there, 2 at half that distance and 0.5 at twice it.
   */
  update(face: FaceMeasurement, referenceEyeSpan: number): HeadPose {
    const target = { x: clamp(face.x, 0.2, 0.8), y: clamp(face.y, 0.2, 0.8), eyeSpan: face.eyeSpan };
    const previous = this.smoothed ?? target;
    const mix = (from: number, to: number) => from + this.smoothingFactor * (to - from);

    this.smoothed = {
      x: mix(previous.x, target.x),
      y: mix(previous.y, target.y),
      eyeSpan: mix(previous.eyeSpan, target.eyeSpan),
    };
    this.faceVisible = true;

    return {
      x: this.smoothed.x,
      y: this.smoothed.y,
      z: clamp(this.smoothed.eyeSpan / referenceEyeSpan, 0.4, 2.5),
    };
  }

  /** The current smoothed eye span, or null when no face is in view. */
  getEyeSpan(): number | null {
    return this.smoothed && this.faceVisible ? this.smoothed.eyeSpan : null;
  }

  /** No face in view. The last pose stays, so the view glides on when the face returns. */
  faceLost(): void {
    this.faceVisible = false;
  }
}

export function headPoseToCamera(
  headPose: HeadPose,
  strengthX: number = 3,
  strengthY: number = 3,
  strengthZ: number = 4,
  baseZ: number = 8
): { x: number; y: number; z: number } {
  const cameraX = (0.5 - headPose.x) * strengthX;
  const cameraY = (0.5 - headPose.y) * strengthY;
  const cameraZ = baseZ - (headPose.z - 1) * strengthZ;

  return { x: cameraX, y: cameraY, z: cameraZ };
}
