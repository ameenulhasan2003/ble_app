
export enum PktType {
  AUDIO_UPLOAD = 0x01,
  CONTROL = 0x03
}

export enum MotorSpeed {
  FAST = 1,
  SLOW = 2
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  DISCONNECTING = 'DISCONNECTING'
}

export interface BleDeviceState {
  id: string;
  name: string;
  state: ConnectionState;
}

export interface UploadProgress {
  bytesSent: number;
  totalBytes: number;
  isUploading: boolean;
  status: string;
}
