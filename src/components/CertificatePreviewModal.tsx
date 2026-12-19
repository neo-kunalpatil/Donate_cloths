import { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Download, FileText, Loader2, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  downloadCertificatePdf,
  fetchCertificatePdfBlob,
  type CertificateApiItem,
} from '../services/certificateApi';
import type { CertificateRecord } from '../types';

export type CertificateViewData = Pick<
  CertificateApiItem | CertificateRecord,
  | 'certificateId'
  | 'donorName'
  | 'itemType'
  | 'donationCategory'
  | 'actualQuantity'
  | 'organizationName'
  | 'issuedDate'
>;

interface CertificatePreviewModalProps {
  open: boolean;
  certificate: CertificateViewData | null;
  onClose: () => void;
}

function RibbonEmblem({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 56"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="24" cy="18" r="11" stroke="#B8923E" strokeWidth="2.4" />
      <circle cx="24" cy="18" r="7" stroke="#D4B76A" strokeWidth="1.2" />
      <path
        d="M18.2 27.5L14 48L21.5 42.5L24 37.5"
        stroke="#B8923E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M29.8 27.5L34 48L26.5 42.5L24 37.5"
        stroke="#B8923E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CertificatePreviewModal({
  open,
  certificate,
  onClose,
}: CertificatePreviewModalProps) {
  const [viewMode, setViewMode] = useState<'interactive' | 'pdf'>('interactive');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !certificate) {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
        setPdfUrl(null);
      }
      setPdfError('');
      setViewMode('interactive');
      setTilt({ rx: 0, ry: 0 });
      return;
    }
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, certificate?.certificateId]);

  useEffect(() => {
    if (!open || !certificate || viewMode !== 'pdf' || pdfUrl) return;
    let active = true;
    setPdfLoading(true);
    setPdfError('');
    fetchCertificatePdfBlob(certificate.certificateId, 'preview')
      .then((blob) => {
        if (!active) return;
        const url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setPdfError(err instanceof Error ? err.message : 'Unable to load certificate PDF preview.');
      })
      .finally(() => {
        if (active) setPdfLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, certificate, viewMode, pdfUrl]);

  if (!open || !certificate) return null;

  const categoryWord =
    certificate.donationCategory ||
    (certificate.itemType === 'BLANKET'
      ? certificate.actualQuantity === 1
        ? 'blanket'
        : 'blankets'
      : certificate.actualQuantity === 1
      ? 'jacket'
      : 'jackets');

  const donorFontSize =
    certificate.donorName.length > 38
      ? 'text-xl sm:text-2xl'
      : certificate.donorName.length > 26
      ? 'text-2xl sm:text-3xl'
      : 'text-3xl sm:text-4xl';

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCertificatePdf(certificate.certificateId);
      toast.success('Certificate PDF downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download certificate PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(certificate.certificateId);
      setCopiedId(true);
      toast.success('Certificate ID copied.');
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error('Unable to copy Certificate ID.');
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 3.5, ry: x * 3.5 });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F1D3A] text-[#D4B76A]">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="cert-modal-title"
                className="font-display text-base font-extrabold text-[#0F172A] sm:text-lg"
              >
                Certificate of Appreciation
              </h2>
              <p className="text-xs font-medium text-[#64748B]">
                Issued {certificate.issuedDate} · A4 Landscape PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#F1F5F9] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('interactive')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                  viewMode === 'interactive'
                    ? 'bg-white text-[#0F1D3A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Certificate
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                  viewMode === 'pdf'
                    ? 'bg-white text-[#0F1D3A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF Preview
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto bg-[#F1F5F9] p-4 sm:p-6">
          {viewMode === 'interactive' ? (
            <div className="mx-auto w-full max-w-[780px] [perspective:1200px]">
              <div
                ref={cardRef}
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
                style={{
                  transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                  transition: 'transform 180ms ease-out',
                }}
                className="relative w-full overflow-hidden rounded-lg bg-[#0F1D3A] p-3.5 shadow-2xl sm:p-5"
              >
                {/* Printable Ivory Certificate Sheet */}
                <div className="relative bg-[#FCFBF8] px-6 py-7 text-center sm:px-12 sm:py-9">
                  {/* Top & Bottom navy accent strips */}
                  <div className="absolute inset-x-0 top-0 h-1.5 bg-[#1C315E]" />
                  <div className="absolute inset-x-0 bottom-0 h-1.5 bg-[#1C315E]" />

                  {/* Double subtle gold borders */}
                  <div className="pointer-events-none absolute inset-3 border-[1.5px] border-[#B8923E]" />
                  <div className="pointer-events-none absolute inset-[18px] border border-[#D4B76A]/80" />

                  {/* Gold corner brackets */}
                  <span className="pointer-events-none absolute left-6 top-6 h-5 w-5 border-l-2 border-t-2 border-[#B8923E]" />
                  <span className="pointer-events-none absolute right-6 top-6 h-5 w-5 border-r-2 border-t-2 border-[#B8923E]" />
                  <span className="pointer-events-none absolute bottom-6 left-6 h-5 w-5 border-b-2 border-l-2 border-[#B8923E]" />
                  <span className="pointer-events-none absolute bottom-6 right-6 h-5 w-5 border-b-2 border-r-2 border-[#B8923E]" />

                  <div className="relative z-10 flex flex-col items-center">
                    <RibbonEmblem className="h-9 w-8 sm:h-11 sm:w-10" />

                    <p className="mt-2 font-display text-lg font-extrabold tracking-[0.22em] text-[#0F1D3A] sm:text-xl">
                      BLANKET RUN
                    </p>
                    <p className="mt-0.5 text-xs italic font-medium text-[#B8923E]">
                      Share Warmth. Deliver Hope.
                    </p>

                    <h3 className="mt-5 font-display text-xl font-extrabold tracking-[0.12em] text-[#0F1D3A] sm:mt-6 sm:text-[28px]">
                      CERTIFICATE OF APPRECIATION
                    </h3>
                    <div className="mt-2.5 h-[1.5px] w-48 bg-[#EFE6CE]" />

                    <p className="mt-4 text-xs font-medium text-[#64748B] sm:text-sm">
                      Proudly presented to
                    </p>

                    <p
                      className={`mt-2 max-w-full break-words font-serif font-bold italic text-[#0F1D3A] ${donorFontSize}`}
                    >
                      {certificate.donorName}
                    </p>
                    <div className="mt-2 h-px w-[78%] bg-[#B8923E]" />

                    <p className="mt-5 max-w-xl text-xs leading-relaxed text-[#334155] sm:text-[14px]">
                      In recognition of your generous contribution of{' '}
                      <strong className="font-bold text-[#0F1D3A]">
                        {certificate.actualQuantity} {categoryWord}
                      </strong>{' '}
                      to {certificate.organizationName} through the Blanket Run initiative.
                    </p>
                    <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#334155] sm:text-[13.5px]">
                      Your kindness brings warmth, comfort and hope to those in need.
                    </p>

                    {/* Footer metadata row */}
                    <div className="mt-7 grid w-full grid-cols-3 items-end gap-2 px-1 sm:mt-8 sm:px-3">
                      <div className="text-left">
                        <p className="text-[10px] font-medium text-[#64748B] sm:text-xs">
                          Issued on
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-[#0F1D3A] sm:text-sm">
                          {certificate.issuedDate}
                        </p>
                      </div>

                      <div className="flex flex-col items-center">
                        <RibbonEmblem className="h-7 w-6" />
                        <div className="mt-1.5 h-px w-28 bg-[#D4B76A] sm:w-36" />
                        <p className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-[#64748B] sm:text-[10px]">
                          Authorized Issuer
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] font-medium text-[#64748B] sm:text-xs">
                          Issued by
                        </p>
                        <p className="mt-0.5 truncate text-xs font-bold text-[#0F1D3A] sm:text-sm">
                          {certificate.organizationName}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 h-px w-full bg-[#D4B76A]/80" />
                    <button
                      type="button"
                      onClick={handleCopyId}
                      title="Click to copy Certificate ID"
                      className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] font-medium text-[#64748B] transition-colors hover:text-[#0F1D3A] sm:text-xs"
                    >
                      {copiedId && <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />}
                      Certificate ID: {certificate.certificateId}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex h-[540px] w-full max-w-[780px] items-center justify-center overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-inner">
              {pdfLoading ? (
                <div className="flex flex-col items-center gap-2 text-[#64748B]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#1D5BF5]" />
                  <p className="text-xs font-bold">Rendering official A4 PDF...</p>
                </div>
              ) : pdfError ? (
                <div className="max-w-sm space-y-2 p-6 text-center">
                  <p className="text-sm font-bold text-[#B91C1C]">{pdfError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfError('');
                      setPdfUrl(null);
                      setViewMode('interactive');
                      window.setTimeout(() => setViewMode('pdf'), 0);
                    }}
                    className="rounded-lg bg-[#1D5BF5] px-4 py-2 text-xs font-bold text-white"
                  >
                    Retry PDF Preview
                  </button>
                </div>
              ) : pdfUrl ? (
                <iframe
                  src={`${pdfUrl}#toolbar=1&navpanes=0&view=FitH`}
                  title={`Certificate PDF ${certificate.certificateId}`}
                  className="h-full w-full border-0"
                />
              ) : null}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-4 sm:px-6">
          <p className="text-xs font-medium text-[#64748B]">
            Same Certificate ID &amp; issue date are preserved on every download.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F1D3A] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#1C315E] disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {downloading ? 'Generating PDF...' : 'Download Certificate PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
