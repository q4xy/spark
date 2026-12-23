import { useEffect, useRef, useState } from 'react';
import { Camera, EyeOff, ImagePlus, RotateCcw, Send, X } from 'lucide-react';
import {
  MAX_BASE64_DATA_URL_CHARS,
  MAX_MEDIA_DIMENSION,
  MEDIA_JPEG_QUALITY,
} from '../lib/constants';
import { cn, compressImageToDataUrl } from '../lib/utils';

interface SnapCaptureModalProps {
  peerName: string;
  onClose: () => void;
  onSendSnap: (params: {
    dataUrl: string;
    caption?: string;
    viewOnce: boolean;
  }) => Promise<void>;
}

export function SnapCaptureModal({ peerName, onClose, onSendSnap }: SnapCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [preview, setPreview] = useState<{ dataUrl: string } | null>(null);
  const [compressError, setCompressError] = useState('');
  const [caption, setCaption] = useState('');
  const [viewOnce, setViewOnce] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera unavailable on this device. Pick a photo instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (active) {
          setCameraError('Camera permission denied or unavailable. Choose an image below.');
        }
      }
    }

    if (!preview) {
      void startCamera();
    }

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [preview]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    const rawBlob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, 'image/jpeg', 0.85)
    );
    if (!rawBlob) return;

    try {
      setCompressError('');
      const compressed = await compressImageToDataUrl(
        rawBlob,
        MAX_MEDIA_DIMENSION,
        MEDIA_JPEG_QUALITY,
        MAX_BASE64_DATA_URL_CHARS
      );
      stopCamera();
      setPreview({ dataUrl: compressed.dataUrl });
    } catch (err) {
      setCompressError(err instanceof Error ? err.message : 'Could not compress photo.');
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setCompressError('');
      const compressed = await compressImageToDataUrl(
        file,
        MAX_MEDIA_DIMENSION,
        MEDIA_JPEG_QUALITY,
        MAX_BASE64_DATA_URL_CHARS
      );
      stopCamera();
      setPreview({ dataUrl: compressed.dataUrl });
    } catch (err) {
      setCompressError(err instanceof Error ? err.message : 'Could not compress photo.');
    }
  };

  const handleSend = async () => {
    if (!preview || sending) return;
    setSending(true);
    try {
      await onSendSnap({
        dataUrl: preview.dataUrl,
        caption: caption.trim() || undefined,
        viewOnce,
      });
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-[#07090B]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handleFilePick(e)}
      />

      <div className="relative flex h-full w-full max-w-[460px] flex-col bg-[#0B0E11] sm:h-[90vh] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-[#232C36]">
        {/* Header */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-4 py-3.5 pt-safe">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-black/45 p-2 text-[#ECEEF0] transition-colors hover:bg-black/75"
            aria-label="Close snap camera"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="rounded-full bg-black/45 px-3 py-1 text-[12.5px] font-medium text-[#ECEEF0]">
            Snap to {peerName}
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-full bg-black/45 p-2 text-[#ECEEF0] transition-colors hover:bg-black/75"
            title="Upload from gallery"
            aria-label="Choose photo"
          >
            <ImagePlus className="h-5 w-5" />
          </button>
        </div>

        {/* Camera / Preview Viewport */}
        <div className="relative flex flex-1 items-center justify-center bg-[#0B0E11]">
          {preview ? (
            <img
              src={preview.dataUrl}
              alt="Snap preview"
              className="h-full w-full object-cover"
            />
          ) : cameraError ? (
            <div className="max-w-xs space-y-4 px-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#232C36] bg-[#181F26] text-[#9BA6B2]">
                <Camera className="h-6 w-6" />
              </div>
              <p className="text-[13px] leading-relaxed text-[#9BA6B2]">{cameraError}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2EA073] px-4 text-[13.5px] font-medium text-[#0B0E11] hover:bg-[#35B07F]"
              >
                <ImagePlus className="h-4 w-4" />
                Pick or Capture Photo
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Bottom controls */}
        <div className="z-20 border-t border-[#1C1C1E] bg-[#0D0D0D] px-4 py-4 pb-safe">
          {compressError && (
            <p className="mb-2.5 rounded-lg border border-[#E06363]/35 bg-[#E06363]/10 px-3 py-1.5 text-center text-[12px] text-[#F0A0A0]">
              {compressError}
            </p>
          )}
          {preview ? (
            <div className="space-y-3">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={140}
                placeholder="Add a caption…"
                className="h-10 w-full rounded-xl border border-[#232C36] bg-[#181F26] px-3.5 text-[13.5px] text-[#ECEEF0] placeholder:text-[#65727F] focus:border-[#2EA073] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#232C36] bg-[#181F26] px-3 text-[13px] text-[#9BA6B2] hover:text-[#ECEEF0]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewOnce((v) => !v)}
                    className={cn(
                      'inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-medium transition-colors',
                      viewOnce
                        ? 'border-[#E5A048]/45 bg-[#E5A048]/12 text-[#E5A048]'
                        : 'border-[#232C36] bg-[#181F26] text-[#9BA6B2]'
                    )}
                    title="Auto-clear photo after recipient opens it"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    {viewOnce ? 'View once' : 'Keep'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-[0.875rem] font-semibold text-black disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6 py-1">
              <button
                type="button"
                onClick={handleCapture}
                disabled={!cameraReady}
                className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[#ECEEF0] p-1 transition-transform active:scale-95 disabled:opacity-40"
                aria-label="Take snap"
              >
                <span className="h-full w-full rounded-full bg-[#ECEEF0]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
