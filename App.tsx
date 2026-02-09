
import React, { useState, useEffect, useCallback } from 'react';
import { bleService } from './services/bleService';
import { processAudioForFirmware } from './services/audioService';
import { ConnectionState, MotorSpeed, UploadProgress } from './types';

export default function App() {
  const [deviceState, setDeviceState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [deviceName, setDeviceName] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    bytesSent: 0,
    totalBytes: 0,
    isUploading: false,
    status: ""
  });
  const [selectedSpeed, setSelectedSpeed] = useState<MotorSpeed>(MotorSpeed.FAST);

  // Synchronize UI state with hardware-level disconnection
  useEffect(() => {
    bleService.onDisconnect = () => {
      setDeviceState(ConnectionState.DISCONNECTED);
      setDeviceName("");
      setUploadProgress(prev => prev.isUploading ? {
        ...prev,
        isUploading: false,
        status: "Disconnected: Hardware connection lost."
      } : prev);
    };
    return () => {
      bleService.onDisconnect = null;
    };
  }, []);

  const handleConnect = async () => {
    try {
      setDeviceState(ConnectionState.CONNECTING);
      const name = await bleService.scanAndConnect();
      setDeviceName(name);
      setDeviceState(ConnectionState.CONNECTED);
    } catch (err) {
      setDeviceState(ConnectionState.DISCONNECTED);
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("User cancelled")) {
        alert("Connection Failed: " + msg);
      }
    }
  };

  const handleDisconnect = () => {
    bleService.disconnect();
    setDeviceState(ConnectionState.DISCONNECTED);
    setDeviceName("");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const startUpload = async () => {
    if (!selectedFile) return;

    try {
      setUploadProgress({
        bytesSent: 0,
        totalBytes: 0,
        isUploading: true,
        status: "Resampling audio to 8kHz..."
      });

      const processedData = await processAudioForFirmware(selectedFile);
      
      setUploadProgress(prev => ({ 
        ...prev, 
        totalBytes: processedData.length,
        status: "Streaming packets..." 
      }));

      await bleService.streamAudio(processedData, (sent, total) => {
        setUploadProgress(prev => ({ ...prev, bytesSent: sent }));
      });

      setUploadProgress(prev => ({ ...prev, status: "Finalizing & starting motor..." }));
      await bleService.sendFinishCommand(selectedSpeed);

      setUploadProgress(prev => ({ 
        ...prev, 
        isUploading: false, 
        status: "Upload Successful! Firmware rebooting playback." 
      }));

    } catch (err) {
      setUploadProgress(prev => ({ 
        ...prev, 
        isUploading: false, 
        status: "Error: " + (err instanceof Error ? err.message : String(err)) 
      }));
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-4 md:p-8 max-w-lg mx-auto bg-gray-50">
      <header className="w-full mb-8 pt-4">
        <h1 className="text-2xl font-bold text-gray-800 tracking-tight">BLE Audio Tool</h1>
        <p className="text-sm text-gray-500 font-medium">ESP32_PRO_SYSTEM Contract v1.2</p>
      </header>

      <div className="w-full bg-white rounded-3xl p-6 shadow-sm border border-gray-100 mb-6 transition-all">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${
              deviceState === ConnectionState.CONNECTED ? 'bg-green-500 animate-pulse' :
              deviceState === ConnectionState.CONNECTING ? 'bg-amber-400 animate-pulse' : 'bg-gray-300'
            }`} />
            <span className="font-semibold text-gray-700">
              {deviceState === ConnectionState.CONNECTED ? deviceName : 
               deviceState === ConnectionState.CONNECTING ? 'Connecting...' : 'Not Connected'}
            </span>
          </div>
          {deviceState === ConnectionState.CONNECTED ? (
            <button 
              onClick={handleDisconnect}
              className="text-xs font-bold text-red-500 hover:text-red-600 uppercase tracking-widest"
            >
              Disconnect
            </button>
          ) : (
            <button 
              onClick={handleConnect}
              disabled={deviceState === ConnectionState.CONNECTING}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-6 py-2 rounded-full text-sm font-bold shadow-md transition-all active:scale-95"
            >
              SCAN DEVICE
            </button>
          )}
        </div>
      </div>

      <div className={`w-full bg-white rounded-3xl p-6 shadow-sm border border-gray-100 transition-all ${
        deviceState !== ConnectionState.CONNECTED ? 'opacity-40 pointer-events-none' : ''
      }`}>
        <h2 className="text-lg font-bold text-gray-800 mb-6">Production Audio Upload</h2>
        
        <div className="mb-6">
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Select WAV/MP3 Source</label>
          <div className="relative group">
            <input 
              type="file" 
              accept="audio/*"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
            <div className="border-2 border-dashed border-gray-200 group-hover:border-indigo-300 rounded-2xl p-6 text-center transition-colors">
              <i className="fa-solid fa-cloud-arrow-up text-3xl text-gray-300 mb-2 group-hover:text-indigo-400"></i>
              <p className="text-sm text-gray-600 truncate px-2">
                {selectedFile ? selectedFile.name : "Tap to browse local files"}
              </p>
            </div>
          </div>
        </div>

        <div className="mb-8">
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Post-Upload Motor Speed</label>
          <div className="flex gap-4">
            <button 
              onClick={() => setSelectedSpeed(MotorSpeed.FAST)}
              className={`flex-1 py-3 rounded-2xl text-sm font-bold border-2 transition-all ${
                selectedSpeed === MotorSpeed.FAST ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-100 bg-white text-gray-400'
              }`}
            >
              FAST (Type 0x03:1)
            </button>
            <button 
              onClick={() => setSelectedSpeed(MotorSpeed.SLOW)}
              className={`flex-1 py-3 rounded-2xl text-sm font-bold border-2 transition-all ${
                selectedSpeed === MotorSpeed.SLOW ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-100 bg-white text-gray-400'
              }`}
            >
              SLOW (Type 0x03:2)
            </button>
          </div>
        </div>

        <button 
          onClick={startUpload}
          disabled={!selectedFile || uploadProgress.isUploading}
          className="w-full bg-gray-900 hover:bg-black disabled:bg-gray-200 text-white py-4 rounded-2xl font-bold shadow-xl transition-all active:scale-95 flex items-center justify-center gap-3"
        >
          {uploadProgress.isUploading ? (
            <>
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              UPLOADING...
            </>
          ) : (
            "START FIRMWARE STREAM"
          )}
        </button>

        {uploadProgress.isUploading || uploadProgress.status ? (
          <div className="mt-8 pt-8 border-t border-gray-100">
            <div className="flex justify-between text-xs font-bold text-gray-500 mb-2">
              <span className="uppercase">{uploadProgress.status}</span>
              {uploadProgress.isUploading && (
                <span>{Math.round((uploadProgress.bytesSent / uploadProgress.totalBytes) * 100)}%</span>
              )}
            </div>
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${(uploadProgress.bytesSent / uploadProgress.totalBytes) * 100}%` }}
              />
            </div>
            <div className="mt-2 text-[10px] text-gray-400 font-mono">
              Bytes: {uploadProgress.bytesSent.toLocaleString()} / {uploadProgress.totalBytes.toLocaleString()}
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-12 p-4 bg-amber-50 rounded-2xl border border-amber-100 flex gap-3">
        <i className="fa-solid fa-shield-halved text-amber-500 mt-1"></i>
        <div className="text-[11px] text-amber-800 leading-relaxed font-medium">
          <strong>Firmware Stability Guard:</strong> This tool strictly enforces a 400-byte MTU payload 
          limit and a 15ms inter-packet delay to prevent ESP32 queue overflow (xQueue size 8).
          Audio is resampled to 8000Hz PCM-16 Mono prior to streaming.
        </div>
      </div>
    </div>
  );
}
