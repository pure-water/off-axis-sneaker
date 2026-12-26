import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Maximize, Minimize, Settings, Bug, Play, Pause } from 'lucide-react';
import FaceMeshView from './components/FaceMeshView';
import ThreeView, { ThreeViewHandle } from './components/ThreeView';
import CalibrationWizard from './components/CalibrationWizard';
import ShoeControlPanel from './components/ShoeControlPanel';
import { FaceMeasurement, HeadPose, HeadPoseTracker, estimateEyeSpan } from './utils/headPose';
import { calibrationManager, CalibrationData } from './utils/calibration';


const getModelDefaults = (modelName: string) => {
  const normalized = modelName.trim().toLowerCase();
  if (normalized === 'shoe') {
    return {
      position: { x: 0.006, y: -0.11, z: -0.139 },
      scale: 0.055,
      rotation: { x: 0, y: -0.628, z: 0 }
    };
  }

  return {
    position: { x: 0, y: -0.07, z: -0.03 },
    scale: 0.071,
    rotation: { x: 0, y: -0.628, z: 0 }
  };
};

function App() {
  const [isCdnAvailable, setIsCdnAvailable] = useState(true);
  const [isCheckingCdn, setIsCheckingCdn] = useState(true);
  const [currentHeadPose, setCurrentHeadPose] = useState<HeadPose | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCalibration, setShowCalibration] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationData>(calibrationManager.getCalibration());
  const [debugMode, setDebugMode] = useState(false);
  const [shoePosition, setShoePosition] = useState(getModelDefaults('shoe').position);
  const [shoeScale, setShoeScale] = useState(getModelDefaults('shoe').scale);
  const [shoeRotation, setShoeRotation] = useState(getModelDefaults('shoe').rotation);
  const [currentModel, setCurrentModel] = useState('shoe');
  const [modelOptions, setModelOptions] = useState<string[]>(['shoe']);
  const headPoseTrackerRef = useRef(new HeadPoseTracker(0.3));
  const threeViewRef = useRef<ThreeViewHandle>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  // The view moves by itself and the camera is off
  const [selfMoving, setSelfMoving] = useState(false);
  const [showNoCamera, setShowNoCamera] = useState(false);

  useEffect(() => {
    const checkCdnAvailability = async () => {
      setIsCheckingCdn(true);
      try {
        const faceMeshResponse = await fetch(
          'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js',
          { method: 'HEAD' }
        );

        const cameraResponse = await fetch(
          'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js',
          { method: 'HEAD' }
        );

        const drawingResponse = await fetch(
          'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js',
          { method: 'HEAD' }
        );

        setIsCdnAvailable(faceMeshResponse.ok && cameraResponse.ok && drawingResponse.ok);
      } catch (error) {
        console.error('Error checking CDN availability:', error);
        setIsCdnAvailable(false);
      } finally {
        setIsCheckingCdn(false);
      }
    };

    checkCdnAvailability();

    const intervalId = setInterval(checkCdnAvailability, 60000);

    return () => clearInterval(intervalId);
  }, []);


  useEffect(() => {
    const loadModelOptions = async () => {
      try {
        const response = await fetch('/models/index.json');
        if (!response.ok) {
          return;
        }
        const models = await response.json();
        if (Array.isArray(models) && models.length > 0) {
          setModelOptions(models);
          if (!models.includes('shoe')) {
            setCurrentModel(models[0]);
            if (threeViewRef.current) {
              threeViewRef.current.setModel(models[0]);
            }
          }
        }
      } catch (error) {
        console.warn('Could not load model index:', error);
      }
    };

    loadModelOptions();
  }, []);

  const handleModelLoaded = useCallback((transform: { position: { x: number; y: number; z: number }; scale: number; rotation: { x: number; y: number; z: number } }) => {
    setShoePosition(transform.position);
    setShoeScale(transform.scale);
    setShoeRotation(transform.rotation);
    setModelError(null);
  }, []);

  const handleHeadPoseUpdate = useCallback((face: FaceMeasurement | null) => {
    if (face) {
      const { referenceEyeSpan, viewingDistanceCm } = calibrationManager.getCalibration();
      setCurrentHeadPose(
        headPoseTrackerRef.current.update(face, referenceEyeSpan ?? estimateEyeSpan(viewingDistanceCm))
      );
    } else {
      headPoseTrackerRef.current.faceLost();
      setCurrentHeadPose(null);
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } catch (error) {
        console.error('Error entering fullscreen:', error);
      }
    } else {
      try {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } catch (error) {
        console.error('Error exiting fullscreen:', error);
      }
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Calibration is only needed to follow a head, so ask for it once there is a camera
  const handleCameraReady = useCallback(() => {
    if (!calibrationManager.isCalibrated()) {
      setShowCalibration(true);
    }
  }, []);

  const handleCameraUnavailable = useCallback(() => {
    setSelfMoving(true);
    setShowNoCamera(true);
  }, []);

  useEffect(() => {
    if (!showNoCamera) return;
    const timer = setTimeout(() => setShowNoCamera(false), 6000);
    return () => clearTimeout(timer);
  }, [showNoCamera]);

  const handleCalibrationComplete = () => {
    // The user is now at the distance they entered: remember how far apart their eyes look from there.
    calibrationManager.saveCalibration({ referenceEyeSpan: headPoseTrackerRef.current.getEyeSpan() ?? undefined });
    const newCalibration = calibrationManager.getCalibration();
    setCalibration(newCalibration);
    if (threeViewRef.current) {
      threeViewRef.current.updateCalibration(newCalibration);
    }
  };

  const toggleDebugMode = () => {
    const newDebugMode = !debugMode;
    setDebugMode(newDebugMode);
    if (threeViewRef.current) {
      threeViewRef.current.setDebugMode(newDebugMode);
    }
  };

  const handleShoePositionChange = (x: number, y: number, z: number) => {
    setShoePosition({ x, y, z });
    if (threeViewRef.current) {
      threeViewRef.current.updateModelPosition(x, y, z);
    }
  };

  const handleShoeScaleChange = (scale: number) => {
    setShoeScale(scale);
    if (threeViewRef.current) {
      threeViewRef.current.updateModelScale(scale);
    }
  };

  const handleModelChange = (modelName: string) => {
    const defaults = getModelDefaults(modelName);

    setCurrentModel(modelName);
    setModelError(null);
    setModelOptions((prev) => (prev.includes(modelName) ? prev : [...prev, modelName]));
    setShoePosition(defaults.position);
    setShoeScale(defaults.scale);
    setShoeRotation(defaults.rotation);

    if (threeViewRef.current) {
      threeViewRef.current.setModel(modelName);
      setTimeout(() => {
        if (!threeViewRef.current) return;
        threeViewRef.current.updateModelPosition(defaults.position.x, defaults.position.y, defaults.position.z);
        threeViewRef.current.updateModelScale(defaults.scale);
        threeViewRef.current.updateModelRotation(defaults.rotation.x, defaults.rotation.y, defaults.rotation.z);
      }, 0);
    }
  };

  const handleShoeRotationChange = (x: number, y: number, z: number) => {
    setShoeRotation({ x, y, z });
    if (threeViewRef.current) {
      threeViewRef.current.updateModelRotation(x, y, z);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (threeViewRef.current) {
        const pos = threeViewRef.current.getModelPosition();
        const scale = threeViewRef.current.getModelScale();
        const rot = threeViewRef.current.getModelRotation();
        setShoePosition(pos);
        setShoeScale(scale);
        setShoeRotation(rot);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col relative">
      <main className="flex-1 relative">
        {!isCheckingCdn && !isCdnAvailable && (
          <div className="absolute top-4 left-4 right-4 z-30 max-w-2xl mx-auto p-3 bg-yellow-50 text-yellow-800 rounded-md">
            <p className="text-sm">
              We're having trouble connecting to the required resources. Please check your internet connection.
            </p>
          </div>
        )}

        {modelError && (
          <div className="absolute top-4 left-4 z-30 max-w-md p-3 bg-yellow-50 text-yellow-800 rounded-md">
            <p className="text-sm">{modelError}</p>
          </div>
        )}

        <div className="absolute inset-0">
          <ThreeView
            headPose={currentHeadPose}
            selfMoving={selfMoving}
            onModelLoaded={handleModelLoaded}
            onModelError={setModelError}
            ref={threeViewRef}
          />
        </div>

        <ShoeControlPanel
          onPositionChange={handleShoePositionChange}
          onScaleChange={handleShoeScaleChange}
          onRotationChange={handleShoeRotationChange}
          initialPosition={shoePosition}
          initialScale={shoeScale}
          initialRotation={shoeRotation}
          modelOptions={modelOptions}
          currentModel={currentModel}
          onModelChange={handleModelChange}
        />

        {!selfMoving && (
          <div className="absolute bottom-4 right-4 z-10 rounded-lg overflow-hidden shadow-2xl border-2 border-white">
            <div className="w-64 h-48">
              <FaceMeshView
                onHeadPoseUpdate={handleHeadPoseUpdate}
                onCameraReady={handleCameraReady}
                onCameraUnavailable={handleCameraUnavailable}
              />
            </div>
          </div>
        )}

        {showNoCamera && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 bg-black bg-opacity-50 text-white text-sm rounded">
            No camera available: the view moves by itself
          </div>
        )}

        <div className="absolute bottom-4 left-4 z-10 flex flex-col gap-2">
          <button
            onClick={() => setSelfMoving(!selfMoving)}
            className={`p-1.5 ${selfMoving ? 'bg-blue-600' : 'bg-black bg-opacity-50'} hover:bg-opacity-70 text-white rounded transition-colors backdrop-blur-sm`}
            aria-label={selfMoving ? 'Follow my head' : 'Move by itself'}
            title={selfMoving ? 'Follow my head' : 'Move by itself'}
          >
            {selfMoving ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 bg-black bg-opacity-50 hover:bg-opacity-70 text-white rounded transition-colors backdrop-blur-sm"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
          </button>

          <button
            onClick={() => setShowCalibration(true)}
            className="p-1.5 bg-black bg-opacity-50 hover:bg-opacity-70 text-white rounded transition-colors backdrop-blur-sm"
            aria-label="Calibration settings"
            title="Calibration settings"
          >
            <Settings size={14} />
          </button>

          <button
            onClick={toggleDebugMode}
            className={`p-1.5 ${debugMode ? 'bg-blue-600' : 'bg-black bg-opacity-50'} hover:bg-opacity-70 text-white rounded transition-colors backdrop-blur-sm`}
            aria-label="Toggle debug mode"
            title="Toggle debug mode"
          >
            <Bug size={14} />
          </button>
        </div>
      </main>

      {showCalibration && (
        <CalibrationWizard
          onComplete={handleCalibrationComplete}
          onSkip={() => setShowCalibration(false)}
          onClose={() => setShowCalibration(false)}
        />
      )}
    </div>
  );
}

export default App;