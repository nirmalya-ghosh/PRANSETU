import React, { useEffect, useState } from 'react';
import { Download, QrCode, Smartphone, X, ChevronDown } from 'lucide-react';

export interface ApkManifest {
  versionName: string;
  versionCode: number;
  releaseTag: string;
  downloadUrl: string;
  qrImage: string;
  sizeBytes: number;
  sizeLabel: string;
  sha256: string;
  minApi: number;
  updatedAt: string;
}

export const PERMANENT_APK_URL =
  'https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk';
export const PERMANENT_QR_IMAGE = '/assets/pransetu-latest-qr.png';

declare const __APK_BUILD__: ApkManifest;

export function useApkManifest(): ApkManifest {
  const [manifest, setManifest] = useState<ApkManifest>(__APK_BUILD__);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch('/assets/apk-manifest.json', {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) return;
        const next: ApkManifest = await response.json();
        if (next.downloadUrl !== PERMANENT_APK_URL || next.qrImage !== PERMANENT_QR_IMAGE ||
            !Number.isSafeInteger(next.versionCode) || !next.versionName ||
            !/^[a-f0-9]{64}$/i.test(next.sha256) || !(next.sizeBytes > 0)) return;
        setManifest(previous => next.versionCode > previous.versionCode ? next : previous);
      } catch {
        // Offline tabs keep the metadata packaged with this deployment.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return manifest;
}

export const ApkQrCode: React.FC<{ collapsed?: boolean }> = ({ collapsed = false }) => {
  const [expanded, setExpanded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const manifest = useApkManifest();

  const apkUrl = manifest.downloadUrl;
  const qrImageUrl = manifest.qrImage;

  if (collapsed) {
    return (
      <>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full flex items-center justify-center py-2.5 rounded-xl text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
          title={`Download PRANSETU Android APK v${manifest.versionName} (QR Code)`}
        >
          <QrCode className="w-4 h-4" />
        </button>

        {modalOpen && (
          <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
            <div className="relative z-10 w-full max-w-xs glass-card rounded-2xl p-5 space-y-4 animate-scale-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-secondary" />
                  <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    PRANSETU v{manifest.versionName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex justify-center p-3 rounded-xl bg-white border border-outline-variant">
                <img src={qrImageUrl} alt={`Scan to download PRANSETU Android v${manifest.versionName}`} className="w-44 h-44 rounded-lg" />
              </div>
              <p className="text-[11px] text-center text-on-surface-variant">
                Always links to the latest Android build ({manifest.sizeLabel})
              </p>
              <a
                href={apkUrl}
                download="PRANSETU-latest.apk"
                className="w-full py-2.5 rounded-xl bg-secondary/15 hover:bg-secondary/25 border border-secondary/35 text-secondary text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                Download Latest APK ({manifest.sizeLabel})
              </a>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-all border cursor-pointer ${
          expanded
            ? 'bg-primary/12 border-primary/35 text-primary'
            : 'bg-surface-container-lowest/70 border-outline-variant hover:border-primary/40 text-on-surface'
        }`}
      >
        <span className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-primary" />
          <span>Citizen APK v{manifest.versionName}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>

      <div
        className={`overflow-hidden transition-all duration-300 ease-out ${
          expanded ? 'max-h-[420px] opacity-100 mt-2' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest/80 p-3 space-y-2.5">
          <div className="flex justify-center">
            <div className="relative rounded-xl overflow-hidden bg-white p-2 border border-outline-variant">
              <img src={qrImageUrl} alt={`Scan to download PRANSETU Android v${manifest.versionName}`} className="w-[136px] h-[136px] rounded" loading="eager" />
            </div>
          </div>
          <p className="text-[10px] text-center text-on-surface-variant">
            Permanent QR — always serves latest build (v{manifest.versionName})
          </p>
          <a
            href={apkUrl}
            download="PRANSETU-latest.apk"
            className="w-full py-2 rounded-lg bg-secondary/15 hover:bg-secondary/25 border border-secondary/35 text-secondary text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download APK ({manifest.sizeLabel})
          </a>
        </div>
      </div>
    </div>
  );
};
