
export const FIRMWARE_NAME = "ESP32_PRO_SYSTEM";
export const SERVICE_UUID = 0x00FF;
export const CHARACTERISTIC_UUID = 0xFF01;

// Packet Constraints
export const MIN_PACKET_SIZE = 5;
export const MAX_PACKET_SIZE = 512;
export const CHUNK_PAYLOAD_SIZE = 400; // Safe chunk size within 512 limit
export const HEADER_SIZE = 4; // [TYPE][X][X][X]
export const INTER_PACKET_DELAY_MS = 15; // 10-20ms as per contract

// Audio Specs
export const TARGET_SAMPLE_RATE = 8000;
export const WAV_HEADER_SIZE = 44;
