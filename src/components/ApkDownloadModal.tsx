import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileCode2, Info, ShieldCheck, Smartphone, X } from 'lucide-react';
import { VisPayLogo } from './VisPayLogo.tsx';
import type { ApkMetadata } from '../lib/types.ts';

interface ApkDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function ApkDownloadModal({ open, onClose }: ApkDownloadModalProps) {
  const [meta, setMeta] = useState<ApkMetadata | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch('/api/v1/apk-metadata')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApkMetadata | null) => {
        if (active && data) setMeta(data);
      })
      .catch(() => {
        if (active) setMeta(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vispay-apk-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-vispay-in w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl shadow-slate-950/15 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0A369D] px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <VisPayLogo variant="icon" className="w-12 h-12 shadow-sm border border-white/20" />
            <div className="min-w-0">
              <h2 id="vispay-apk-modal-title" className="text-lg font-bold tracking-tight leading-tight">
                VisPay for Android
              </h2>
              <p className="text-xs text-blue-100 mt-0.5">
                Direct APK release · by Visibyl Technologies
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-blue-100 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close download popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-600 leading-relaxed">
            Manage BNPL transactions, API credentials, hybrid settlements, and checkout links natively from your Android phone — no Play Store required.
          </p>

          <div className="grid grid-cols-2 gap-3 text-xs border-y border-slate-100 py-3.5">
            <div>
              <span className="text-slate-500 block">Release version</span>
              <span className="font-mono font-semibold text-slate-900 mt-0.5 block tabular-nums">
                {loading ? 'Checking…' : `v${meta?.version ?? '1.0.0'}`}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">File size</span>
              <span className="font-mono font-semibold text-slate-900 mt-0.5 block tabular-nums">
                {loading ? 'Checking…' : meta?.fileSize || 'Pending release'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Compatibility</span>
              <span className="font-medium text-slate-900 mt-0.5 block">
                {meta?.minAndroidVersion || 'Android 8.0+'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Package ID</span>
              <span className="font-mono text-slate-900 mt-0.5 block truncate">
                {meta?.packageId || 'com.visibyl.vispay'}
              </span>
            </div>
          </div>

          {meta?.available && meta.downloadUrl ? (
            <div className="space-y-2.5">
              <a
                href={meta.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors"
              >
                <Download className="w-4 h-4" />
                Download Android APK
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
              {meta.sha256 && (
                <p className="text-[11px] font-mono text-slate-500 break-all">
                  SHA-256: {meta.sha256}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#0A369D] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p className="font-semibold text-slate-900">Signed APK release URL not connected yet</p>
                  <p className="mt-1">
                    VisPay includes a ready Capacitor Android configuration. Host your signed <span className="font-mono">app-release.apk</span> on cloud storage or GitHub Releases and set <span className="font-mono">APK_DOWNLOAD_URL</span> to activate direct downloads.
                  </p>
                </div>
              </div>
              <a
                href="/api/v1/capacitor-config"
                download="capacitor.config.ts"
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <FileCode2 className="w-4 h-4 text-[#0A369D]" />
                Download Capacitor Android Config
              </a>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#0A369D]" />
              Installation instructions
            </h3>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>Download the official VisPay APK directly from this website.</li>
              <li>Open the downloaded file from your browser or Files app.</li>
              <li>When prompted, allow your browser to install apps from this source.</li>
              <li>Tap Install, then open VisPay and sign in with your account.</li>
            </ol>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-blue-50/70 border border-blue-100 p-3 text-xs text-slate-700 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#0A369D] shrink-0 mt-0.5" />
            <p>
              Because VisPay is distributed directly without Google Play Store, Android will show a standard permission prompt asking you to allow installation from this source.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
