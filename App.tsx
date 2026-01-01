
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BluetoothManager } from './logic/BluetoothManager';
import { KalmanEngine } from './logic/StateSpace';
import { HeartRateData, StateVector, PredictedState } from './types';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  ScatterChart, Scatter, ZAxis, ReferenceLine 
} from 'recharts';

// UI Components
const Header: React.FC = () => (
  <header className="border-b border-cyan-900/50 pb-4 mb-8 flex justify-between items-center">
    <div>
      <h1 className="text-2xl font-bold tracking-widest text-cyan-400">NEUROSTATE LIVE</h1>
      <p className="text-xs text-cyan-700 mt-1 uppercase tracking-tighter">Biometric State-Space Analyzer / v2.1.0-alpha</p>
    </div>
    <div className="text-right">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
        <span className="text-[10px] text-zinc-500 uppercase">Real-Time Core Active</span>
      </div>
    </div>
  </header>
);

const MetricBox: React.FC<{ label: string; value: string | number; unit?: string; sub?: string }> = ({ label, value, unit, sub }) => (
  <div className="bg-zinc-900/30 border border-zinc-800 p-4 rounded-sm relative overflow-hidden group">
    <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500/30 group-hover:bg-cyan-500 transition-colors" />
    <span className="text-[10px] text-cyan-600 uppercase font-bold tracking-wider">{label}</span>
    <div className="flex items-baseline gap-1 mt-1">
      <span className="text-3xl font-light text-zinc-200">{value}</span>
      {unit && <span className="text-xs text-zinc-500">{unit}</span>}
    </div>
    {sub && <div className="text-[9px] text-zinc-600 mt-1 font-mono uppercase truncate">{sub}</div>}
  </div>
);

const App: React.FC = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [bpm, setBpm] = useState(0);
  const [rmssd, setRmssd] = useState(0);
  const [state, setState] = useState<StateVector>({ stress: 0, velocity: 0 });
  const [history, setHistory] = useState<any[]>([]);
  const [phaseData, setPhaseData] = useState<any[]>([]);
  const [isSafari, setIsSafari] = useState(false);
  const [isPulsing, setIsPulsing] = useState(false);

  // Refs for logic engines
  const kalmanRef = useRef<KalmanEngine>(new KalmanEngine());
  const btManagerRef = useRef<BluetoothManager | null>(null);
  const rrWindowRef = useRef<number[]>([]);

  useEffect(() => {
    // Check for browser support
    const ua = navigator.userAgent.toLowerCase();
    const isSafariUA = ua.includes('safari') && !ua.includes('chrome') && !ua.includes('android');
    setIsSafari(isSafariUA || !BluetoothManager.isSupported());
  }, []);

  const handleData = useCallback((data: HeartRateData) => {
    setBpm(data.bpm);
    
    // Trigger visual pulse
    setIsPulsing(true);
    setTimeout(() => setIsPulsing(false), 200);

    // Update RMSSD rolling window (30s approx 30-40 beats)
    if (data.rrIntervals.length > 0) {
      rrWindowRef.current = [...rrWindowRef.current, ...data.rrIntervals].slice(-60);
      const calculatedRMSSD = KalmanEngine.calculateRMSSD(rrWindowRef.current);
      setRmssd(Math.round(calculatedRMSSD));
    }

    // Stress Mapping: Very simple proxy: higher BPM = higher potential stress
    // In a real lab, this would be a normalized baseline-relative value.
    const rawStress = Math.max(0, (data.bpm - 60) * 1.5);
    const filteredState = kalmanRef.current.update(rawStress);
    setState(filteredState);

    // Update charts
    setHistory(prev => [...prev.slice(-30), { 
      time: new Date().toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' }), 
      stress: filteredState.stress.toFixed(2),
      velocity: filteredState.velocity.toFixed(2)
    }]);

    setPhaseData(prev => [...prev.slice(-40), {
      x: filteredState.stress,
      y: filteredState.velocity
    }]);
  }, []);

  const toggleConnection = async () => {
    if (isConnected) {
      btManagerRef.current?.disconnect();
      setIsConnected(false);
    } else {
      try {
        btManagerRef.current = new BluetoothManager(handleData);
        await btManagerRef.current.connect();
        setIsConnected(true);
      } catch (e) {
        alert("Connection Failed. Ensure Bluetooth is on and your device is in pairing mode.");
      }
    }
  };

  const getPredictedState = (): PredictedState => {
    if (state.velocity > 1.5) return 'CASCADING';
    if (state.velocity < -0.8) return 'STABILIZING';
    if (state.stress > 30) return 'NOMINAL';
    return 'QUIESCENT';
  };

  const predictedState = getPredictedState();

  return (
    <div className={`min-h-screen p-4 md:p-8 selection:bg-cyan-500/30 transition-all duration-300 ${isPulsing ? 'bg-[#080808]' : 'bg-[#050505]'}`}>
      <div className="crt-overlay fixed inset-0 z-40 pointer-events-none opacity-40"></div>
      <div className="scanline"></div>

      <div className="max-w-6xl mx-auto relative z-10">
        <Header />

        {isSafari && (
          <div className="mb-6 p-4 bg-red-900/20 border border-red-500/50 rounded-sm text-red-200 text-sm">
            <span className="font-bold">SYSTEM ALERT:</span> Web Bluetooth is not supported in this browser. Please use Chrome, Edge, or an Android browser.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <MetricBox label="Heart Rate" value={bpm} unit="BPM" sub={isConnected ? "Active Feed" : "Sensor Offline"} />
          <MetricBox label="HR Variability" value={rmssd} unit="ms" sub="RMSSD Calculation" />
          <MetricBox label="Stress Index" value={state.stress.toFixed(1)} unit="σ" sub="Kalman Estimated State" />
          <div className={`bg-zinc-900/30 border p-4 rounded-sm relative ${
            predictedState === 'CASCADING' ? 'border-red-500 bg-red-950/20' : 
            predictedState === 'STABILIZING' ? 'border-emerald-500 bg-emerald-950/20' : 
            'border-zinc-800'
          }`}>
            <span className="text-[10px] text-cyan-600 uppercase font-bold tracking-wider">System State</span>
            <div className="mt-1">
              <span className={`text-xl font-bold uppercase tracking-widest ${
                predictedState === 'CASCADING' ? 'text-red-400' : 
                predictedState === 'STABILIZING' ? 'text-emerald-400' : 
                'text-zinc-200'
              }`}>{predictedState}</span>
            </div>
            <div className="text-[9px] text-zinc-500 mt-1 uppercase font-mono">
              Vector: {state.velocity.toFixed(3)} dS/dt
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[500px]">
          {/* Phase Plot */}
          <div className="lg:col-span-1 bg-zinc-900/20 border border-zinc-800/50 p-6 rounded-sm flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-xs font-bold text-cyan-400 uppercase tracking-widest">Phase-Space Analysis</h3>
              <span className="text-[9px] text-zinc-600 font-mono">Stress (x) / Velocity (y)</span>
            </div>
            <div className="flex-grow">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#18181b" />
                  <XAxis type="number" dataKey="x" name="Stress" unit="" stroke="#3f3f46" domain={[0, 'auto']} fontSize={10} />
                  <YAxis type="number" dataKey="y" name="Velocity" unit="" stroke="#3f3f46" domain={[-2, 2]} fontSize={10} />
                  <ZAxis type="number" range={[100, 200]} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', fontSize: '10px' }} />
                  <ReferenceLine y={0} stroke="#3f3f46" strokeDasharray="3 3" />
                  <Scatter name="State" data={phaseData} fill="#22d3ee" line={{ stroke: '#22d3ee', strokeWidth: 1, opacity: 0.3 }} shape="circle" />
                  {phaseData.length > 0 && (
                    <Scatter 
                      name="Current" 
                      data={[phaseData[phaseData.length - 1]]} 
                      fill="#22d3ee" 
                      shape={(props: any) => (
                        <circle cx={props.cx} cy={props.cy} r={6} className="animate-pulse" fill="#22d3ee" />
                      )} 
                    />
                  )}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Temporal Trend */}
          <div className="lg:col-span-2 bg-zinc-900/20 border border-zinc-800/50 p-6 rounded-sm flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-xs font-bold text-cyan-400 uppercase tracking-widest">Temporal Dynamics</h3>
              <span className="text-[9px] text-zinc-600 font-mono">Kalman Filter Residual Plot</span>
            </div>
            <div className="flex-grow">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#18181b" vertical={false} />
                  <XAxis dataKey="time" stroke="#3f3f46" fontSize={10} tick={{ fontSize: 9 }} />
                  <YAxis stroke="#3f3f46" fontSize={10} domain={[0, 'auto']} />
                  <Tooltip contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', fontSize: '10px' }} />
                  <Line type="monotone" dataKey="stress" stroke="#22d3ee" strokeWidth={2} dot={false} animationDuration={300} isAnimationActive={false} />
                  <Line type="monotone" dataKey="velocity" stroke="#f43f5e" strokeWidth={1} dot={false} strokeDasharray="5 5" animationDuration={300} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center">
          <button
            onClick={toggleConnection}
            className={`px-12 py-4 rounded-sm border-2 font-bold tracking-[0.2em] uppercase transition-all duration-500 relative group overflow-hidden ${
              isConnected 
                ? 'border-red-900 text-red-500 hover:bg-red-500 hover:text-white' 
                : 'border-cyan-500 text-cyan-400 hover:bg-cyan-500 hover:text-white pulse-glow'
            }`}
          >
            <span className="relative z-10">{isConnected ? "Terminate Sensor Link" : "Initiate Neural Interface"}</span>
            <div className={`absolute inset-0 opacity-10 group-hover:opacity-20 transition-opacity bg-white`}></div>
          </button>
          
          <div className="mt-6 flex gap-4 text-[9px] text-zinc-600 uppercase tracking-widest font-mono">
            <span className="flex items-center gap-1"><div className="w-1 h-1 bg-cyan-500 rounded-full" /> Stress Level</span>
            <span className="flex items-center gap-1"><div className="w-1 h-1 bg-red-500 rounded-full" /> Delta Gradient</span>
            <span className="flex items-center gap-1"><div className="w-1 h-1 bg-zinc-700 rounded-full" /> 1/1024s Resolution</span>
          </div>
        </div>

        <footer className="mt-20 pt-8 border-t border-zinc-900 text-center">
          <div className="text-[10px] text-zinc-700 uppercase tracking-widest font-mono italic">
            "Modeling the space between beats to understand the chaos within."
          </div>
        </footer>
      </div>
    </div>
  );
};

export default App;
