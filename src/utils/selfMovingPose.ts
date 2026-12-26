import { HeadPose } from './headPose';

/**
 * A stand-in for a tracked head: a slow drift from side to side, up and down, and in and out.
 * The same time always gives the same pose, so runs on different devices can be compared.
 */
export function selfMovingPose(seconds: number): HeadPose {
  const wave = (periodSeconds: number) => Math.sin((2 * Math.PI * seconds) / periodSeconds);

  return {
    x: 0.5 + 0.22 * wave(8),
    y: 0.5 + 0.1 * wave(12),
    z: 1 + 0.3 * wave(16),
  };
}
