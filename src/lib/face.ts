const FACEAPI_CDN = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights";

let facePromise: Promise<any> | null = null;

export function getFaceApi(): Promise<any> {
  if (facePromise) return facePromise;
  facePromise = new Promise((resolve, reject) => {
    if ((window as any).faceapi) return resolve((window as any).faceapi);
    const s = document.createElement("script");
    s.src = FACEAPI_CDN;
    s.onload = async () => {
      try {
        const fa = (window as any).faceapi;
        await Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          fa.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          fa.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        resolve(fa);
      } catch (e) {
        facePromise = null;
        reject(e);
      }
    };
    s.onerror = () => {
      facePromise = null;
      reject(new Error("Gagal memuat face-api dari CDN (cek internet)."));
    };
    document.head.appendChild(s);
  });
  return facePromise;
}

export async function captureDescriptor(fa: any, video: HTMLVideoElement) {
  return fa
    .detectSingleFace(video, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptor();
}
