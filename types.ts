
export interface HeartRateData {
  bpm: number;
  rrIntervals: number[];
  timestamp: number;
}

export interface StateVector {
  stress: number;
  velocity: number;
}

export interface KalmanState {
  x: number[]; // [stress, velocity]
  P: number[][]; // covariance matrix
}

export type PredictedState = 'STABILIZING' | 'CASCADING' | 'NOMINAL' | 'QUIESCENT';
