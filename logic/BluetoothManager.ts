
import { HeartRateData } from '../types';

export class BluetoothManager {
  // Using 'any' for Bluetooth types to resolve environment-specific missing type definitions
  private device: any | null = null;
  private characteristic: any | null = null;
  private onDataCallback: (data: HeartRateData) => void;

  constructor(onData: (data: HeartRateData) => void) {
    this.onDataCallback = onData;
  }

  static isSupported(): boolean {
    // Cast navigator to 'any' to access the 'bluetooth' property which may not be in the default lib types
    return !!(navigator as any).bluetooth;
  }

  async connect(): Promise<void> {
    try {
      // Cast navigator to 'any' to access Web Bluetooth API
      this.device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }],
      });

      const server = await this.device.gatt?.connect();
      if (!server) throw new Error('GATT Server not available');

      const service = await server.getPrimaryService('heart_rate');
      this.characteristic = await service.getCharacteristic('heart_rate_measurement');

      await this.characteristic.startNotifications();
      this.characteristic.addEventListener('characteristicvaluechanged', (event: any) => {
        const value = event.target.value as DataView;
        const parsed = this.parseHeartRateValue(value);
        this.onDataCallback(parsed);
      });

      console.log('Connected to Heart Rate Sensor');
    } catch (error) {
      console.error('Bluetooth Connection Failed:', error);
      throw error;
    }
  }

  disconnect(): void {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.characteristic = null;
  }

  /**
   * Bluetooth Data Parsing logic according to Bluetooth SIG Specification
   * UUID 0x2A37
   */
  private parseHeartRateValue(value: DataView): HeartRateData {
    let offset = 0;
    const flags = value.getUint8(offset);
    offset += 1;

    // Bit 0 of flags determines if BPM is 8-bit or 16-bit
    const rate16Bits = flags & 0x01;
    let bpm: number;
    if (rate16Bits) {
      bpm = value.getUint16(offset, true);
      offset += 2;
    } else {
      bpm = value.getUint8(offset);
      offset += 1;
    }

    // Bit 1 & 2 are sensor contact status bits (ignore for simple BPM)
    
    // Bit 3 is Energy Expended status (ignore)
    if ((flags >> 3) & 0x01) {
      offset += 2;
    }

    // Bit 4 indicates presence of RR-intervals
    const rrIntervals: number[] = [];
    if ((flags >> 4) & 0x01) {
      while (offset + 2 <= value.byteLength) {
        // RR-Interval units are 1/1024 seconds
        const rawRR = value.getUint16(offset, true);
        const msRR = (rawRR / 1024) * 1000;
        rrIntervals.push(msRR);
        offset += 2;
      }
    }

    return {
      bpm,
      rrIntervals,
      timestamp: Date.now(),
    };
  }
}