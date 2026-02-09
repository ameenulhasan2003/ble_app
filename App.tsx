
import React, { useState, useEffect } from 'react';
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

  useEffect(() => {
    bleService.onDisconnect = () => {
      setDeviceState(ConnectionState.DISCONNECTED);
      setDeviceName("");
      setUploadProgress(prev => prev.isUploading ? {
        ...prev,
        isUploading: false,
        status: "HW Link Severed"
      } : prev);
    };
    return () => { bleService.onDisconnect = null; };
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
      if (!msg.includes("User cancelled")) alert("ERR: " + msg);
    }
  };

  const startUpload = async () => {
    if (!selectedFile) return;
    try {
      setUploadProgress({ bytesSent: 0, totalBytes: 0, isUploading: true, status: "DSP Processing..." });
      const processedData = await processAudioForFirmware(selectedFile);
      setUploadProgress(prev => ({ ...prev, totalBytes: processedData.length, status: "Transmitting..." }));
      await bleService.streamAudio(processedData, (sent, total) => {
        setUploadProgress(prev => ({ ...prev, bytesSent: sent }));
      });
      setUploadProgress(prev => ({ ...prev, status: "Executing Control..." }));
      await bleService.sendFinishCommand(selectedSpeed);
      setUploadProgress(prev => ({ ...prev, isUploading: false, status: "System Ready" }));
    } catch (err) {
      setUploadProgress(prev => ({ ...prev, isUploading: false, status: "Fault: " + (err instanceof Error ? err.message : "Stream Error") }));
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col p-6 selection:bg-indigo-500/30">
      {/* Header Bar */}
      <header className="flex justify-between items-center mb-8 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-black tracking-tighter text-white">PRO_LINK <span className="text-indigo-500 text-xs font-mono ml-1">v2.0</span></h1>
          <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">ESP32 Native Interface</p>
        </div>
        <div className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase flex items-center gap-2 ${
          deviceState === ConnectionState.CONNECTED ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-800 text-slate-500'
        }`}>
          <div className={`w-1.5 h-1.5 rounded-full ${deviceState === ConnectionState.CONNECTED ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`} />
          {deviceState === ConnectionState.CONNECTED ? 'ONLINE' : 'OFFLINE'}
        </div>
      </header>

      {/* Main Connection Panel */}
      <div className="bg-slate-900/50 rounded-2xl border border-slate-800 p-5 mb-6 backdrop-blur-sm">
        {deviceState !== ConnectionState.CONNECTED ? (
          <button 
            onClick={handleConnect}
            disabled={deviceState === ConnectionState.CONNECTING}
            className="w-full py-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-[0_0_20px_rgba(79,70,229,0.3)]"
          >
            {deviceState === ConnectionState.CONNECTING ? <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" /> : <i className="fa-solid fa-bolt" />}
            INITIALIZE SYSTEM SCAN
          </button>
        ) : (
          <div className="flex justify-between items-center">
            <div className="overflow-hidden">
              <span className="text-slate-500 text-[10px] font-mono block">DEVICE_ID</span>
              <span className="text-white font-bold truncate block">{deviceName}</span>
            </div>
            <button 
              onClick={() => bleService.disconnect()} 
              className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white border border-slate-700 rounded-lg"
            >
              DISCONNECT
            </button>
          </div>
        )}
      </div>

      {/* Control Area */}
      <div className={`flex-1 space-y-6 transition-opacity duration-500 ${deviceState !== ConnectionState.CONNECTED ? 'opacity-20 pointer-events-none grayscale' : ''}`}>
        
        {/* File Drop Area */}
        <section>
          <label className="text-[10px] font-mono text-indigo-400 mb-2 block tracking-widest uppercase">Input_Source</label>
          <div className="relative group bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden hover:border-indigo-500/50 transition-colors">
            <input 
              type="file" 
              accept="audio/*"
              onChange={(e) => e.target.files?.[0] && setSelectedFile(e.target.files[0])}
              className="absolute inset-0 opacity-0 z-10 cursor-pointer"
            />
            <div className="p-8 text-center">
              <i className="fa-solid fa-microchip text-3xl text-slate-700 mb-3 group-hover:text-indigo-500/50 transition-colors"></i>
              <p className="text-sm font-medium text-slate-300">
                {selectedFile ? selectedFile.name : "Select Firmware Payload"}
              </p>
            </div>
          </div>
        </section>

        {/* Speed Selector */}
        <section>
          <label className="text-[10px] font-mono text-indigo-400 mb-2 block tracking-widest uppercase">Motor_Profile</label>
          <div className="grid grid-cols-2 gap-3">
            {[ {label: 'SPEED_FAST', val: MotorSpeed.FAST}, {label: 'SPEED_SLOW', val: MotorSpeed.SLOW}].map(opt => (
              <button
                key={opt.val}
                onClick={() => setSelectedSpeed(opt.val)}
                className={`py-4 rounded-xl text-xs font-black border transition-all ${
                  selectedSpeed === opt.val ? 'bg-indigo-600/10 border-indigo-500 text-indigo-400 shadow-[inset_0_0_10px_rgba(79,70,229,0.1)]' : 'bg-slate-900 border-slate-800 text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Execution Button */}
        <button 
          onClick={startUpload}
          disabled={!selectedFile || uploadProgress.isUploading}
          className="w-full py-5 rounded-2xl bg-white text-slate-950 font-black text-sm tracking-widest hover:bg-indigo-50 disabled:bg-slate-800 disabled:text-slate-600 transition-all active:scale-95 flex items-center justify-center gap-3"
        >
          {uploadProgress.isUploading ? "UPLOADING PAYLOAD..." : "EXECUTE STREAM"}
        </button>

        {/* Status & Progress */}
        {(uploadProgress.isUploading || uploadProgress.status) && (
          <div className="bg-black/40 rounded-2xl p-5 border border-slate-900">
            <div className="flex justify-between items-end mb-3 font-mono">
              <span className="text-[10px] text-indigo-400 animate-pulse">{uploadProgress.status}</span>
              <span className="text-xs text-white">
                {Math.round((uploadProgress.bytesSent / uploadProgress.totalBytes) * 100) || 0}%
              </span>
            </div>
            <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
              <div 
                className="h-full bg-indigo-500 transition-all duration-300 shadow-[0_0_10px_#6366f1]"
                style={{ width: `${(uploadProgress.bytesSent / uploadProgress.totalBytes) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer System Info */}
      <footer className="mt-8 pt-6 border-t border-slate-900 text-[9px] font-mono text-slate-600 flex justify-between uppercase tracking-tighter">
        <span>Resample: 8kHz Mono</span>
        <span>Delay: 15ms Inter-Pkt</span>
        <span>MTU: 400B</span>
      </footer>
    </div>
  );
}
