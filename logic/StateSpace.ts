
import * as math from 'mathjs';

/**
 * Real-time Kalman Filter for Stress Tracking
 * State x = [stress, velocity]
 * where velocity is dStress/dt
 */
export class KalmanEngine {
  private x: math.Matrix; // State estimate
  private P: math.Matrix; // Estimate covariance
  private F: math.Matrix; // State transition matrix
  private H: math.Matrix; // Observation matrix
  private R: math.Matrix; // Measurement noise covariance
  private Q: math.Matrix; // Process noise covariance
  private lastUpdate: number;

  constructor() {
    this.x = math.matrix([[0], [0]]);
    this.P = math.matrix([[1, 0], [0, 1]]);
    this.F = math.matrix([[1, 1], [0, 1]]); // Default dt=1, will be adjusted
    this.H = math.matrix([[1, 0]]); // We only measure "stress" (derived from BPM)
    this.R = math.matrix([[5]]); // Uncertainty in HR as stress proxy
    this.Q = math.matrix([[0.01, 0], [0, 0.01]]); // Process noise
    this.lastUpdate = Date.now();
  }

  update(measuredStress: number): { stress: number; velocity: number } {
    const now = Date.now();
    const dt = (now - this.lastUpdate) / 1000;
    this.lastUpdate = now;

    // Update transition matrix with real dt
    this.F = math.matrix([[1, dt], [0, 1]]);

    // Predict
    // x = F * x
    this.x = math.multiply(this.F, this.x) as math.Matrix;
    // P = F * P * F' + Q
    this.P = math.add(
      math.multiply(math.multiply(this.F, this.P), math.transpose(this.F)),
      this.Q
    ) as math.Matrix;

    // Update
    // y = z - H * x (Residual)
    const z = math.matrix([[measuredStress]]);
    const y = math.subtract(z, math.multiply(this.H, this.x)) as math.Matrix;

    // S = H * P * H' + R (System uncertainty)
    const S = math.add(
      math.multiply(math.multiply(this.H, this.P), math.transpose(this.H)),
      this.R
    ) as math.Matrix;

    // K = P * H' * S^-1 (Kalman Gain)
    const K = math.multiply(
      math.multiply(this.P, math.transpose(this.H)),
      math.inv(S)
    ) as math.Matrix;

    // x = x + K * y
    this.x = math.add(this.x, math.multiply(K, y)) as math.Matrix;

    // P = (I - K * H) * P
    const I = math.identity(2) as math.Matrix;
    this.P = math.multiply(
      math.subtract(I, math.multiply(K, this.H)),
      this.P
    ) as math.Matrix;

    return {
      stress: this.x.get([0, 0]),
      velocity: this.x.get([1, 0]),
    };
  }

  static calculateRMSSD(rrIntervals: number[]): number {
    if (rrIntervals.length < 2) return 0;
    let sumSquares = 0;
    for (let i = 0; i < rrIntervals.length - 1; i++) {
      const diff = rrIntervals[i + 1] - rrIntervals[i];
      sumSquares += diff * diff;
    }
    return Math.sqrt(sumSquares / (rrIntervals.length - 1));
  }
}
