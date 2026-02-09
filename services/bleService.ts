
import { 
  FIRMWARE_NAME, 
  SERVICE_UUID, 
  CHARACTERISTIC_UUID, 
  CHUNK_PAYLOAD_SIZE, 
  HEADER_SIZE,
  INTER_PACKET_DELAY_MS 
} from '../constants';
import { PktType, MotorSpeed } from '../types';

// Web Bluetooth interfaces
interface BluetoothDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServer;
}

interface BluetoothRemoteGATTServer {
  connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(service: string | number): Promise<BluetoothRemoteGATTService>;
}

interface BluetoothRemoteGATTService {
  getCharacteristic(characteristic: string | number): Promise<BluetoothRemoteGATTCharacteristic>;
}

interface BluetoothRemoteGATTCharacteristic {
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
}

class BleService {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  public onDisconnect: (() => void) | null = null;

  private handleDisconnection = () => {
    console.warn("BLE: Device disconnected externally.");
    this.cleanup();
    if (this.onDisconnect) {
      this.onDisconnect();
    }
  };

  private cleanup() {
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.handleDisconnection);
    }
    this.device = null;
    this.characteristic = null;
  }

  /**
   * Helper to ensure GATT is connected before proceeding
   */
  private async ensureConnected(server: BluetoothRemoteGATTServer): Promise<BluetoothRemoteGATTServer> {
    if (server.connected) return server;
    console.log("BLE: GATT disconnected, attempting re-connection...");
    return await server.connect();
  }

  async scanAndConnect(): Promise<string> {
    try {
      // 1. Request Device
      if (!this.device) {
        this.device = await (navigator as any).bluetooth.requestDevice({
          filters: [{ name: FIRMWARE_NAME }],
          optionalServices: [SERVICE_UUID]
        });
      }

      if (!this.device) throw new Error("No device selected");

      // Register disconnection listener
      this.device.removeEventListener('gattserverdisconnected', this.handleDisconnection);
      this.device.addEventListener('gattserverdisconnected', this.handleDisconnection);

      // 2. Connect to GATT with retries
      console.log("BLE: Connecting to GATT server...");
      let server = this.device.gatt;
      if (!server) throw new Error("GATT not available on device");

      server = await server.connect();
      
      // Stabilization delay - crucial for some Android/Chrome versions
      await new Promise(resolve => setTimeout(resolve, 500));

      if (!server.connected) {
        console.log("BLE: Initial connection check failed, retrying once...");
        server = await server.connect();
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      if (!server.connected) {
        throw new Error("GATT server is not connected after multiple attempts");
      }

      // 3. Discover Services
      console.log("BLE: Discovering primary service...");
      // Check connection one last time before calling getPrimaryService
      server = await this.ensureConnected(server);
      
      const service = await server.getPrimaryService(SERVICE_UUID);
      
      console.log("BLE: Getting characteristic...");
      this.characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

      return this.device.name || "Unknown Device";
    } catch (err) {
      console.error("BLE Error in scanAndConnect:", err);
      this.cleanup();
      throw err;
    }
  }

  async disconnect() {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.cleanup();
  }

  async streamAudio(
    data: Uint8Array, 
    onProgress: (sent: number, total: number) => void
  ) {
    if (!this.characteristic) throw new Error("Not connected to firmware characteristic");
    if (!this.device?.gatt?.connected) throw new Error("GATT Server is disconnected");

    const totalSize = data.length;
    let offset = 0;

    while (offset < totalSize) {
      if (!this.device?.gatt?.connected) {
        throw new Error("Stream aborted: Connection lost during upload");
      }

      const remaining = totalSize - offset;
      const currentChunkSize = Math.min(remaining, CHUNK_PAYLOAD_SIZE);
      
      const packet = new Uint8Array(HEADER_SIZE + currentChunkSize);
      packet[0] = PktType.AUDIO_UPLOAD;
      packet[1] = 0;
      packet[2] = 0;
      packet[3] = 0;
      packet.set(data.subarray(offset, offset + currentChunkSize), HEADER_SIZE);

      try {
        await this.characteristic.writeValueWithoutResponse(packet);
      } catch (err) {
        console.error("Packet write failed:", err);
        throw new Error("Hardware write failed. The peripheral might have dropped the connection.");
      }
      
      offset += currentChunkSize;
      onProgress(offset, totalSize);

      await new Promise(resolve => setTimeout(resolve, INTER_PACKET_DELAY_MS));
    }
  }

  async sendFinishCommand(speed: MotorSpeed) {
    if (!this.characteristic) throw new Error("Not connected");
    if (!this.device?.gatt?.connected) throw new Error("GATT Server is disconnected");

    const packet = new Uint8Array(5);
    packet[0] = PktType.CONTROL;
    packet[1] = 0;
    packet[2] = 0;
    packet[3] = 0;
    packet[4] = speed;

    await this.characteristic.writeValueWithoutResponse(packet);
  }

  get isConnected(): boolean {
    return this.device?.gatt?.connected || false;
  }
}

export const bleService = new BleService();
