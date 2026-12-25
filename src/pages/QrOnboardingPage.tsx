import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Copy, Check, ExternalLink, Smartphone, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function QrOnboardingPage() {
  const { gym, config } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [svgData, setSvgData] = useState('');
  const [copied, setCopied] = useState(false);

  const origin = config?.appBaseUrl || window.location.origin;
  const joinUrl = `${origin}/join/${gym?.slug ?? ''}`;

  useEffect(() => {
    if (!gym?.slug) return;
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, joinUrl, {
        width: 280,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
        errorCorrectionLevel: 'H',
      }).catch(() => {});
    }
    QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    })
      .then(setSvgData)
      .catch(() => {});
  }, [joinUrl, gym?.slug]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadPosterPng = async () => {
    if (!gym) return;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      width: 600,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    });

    const poster = document.createElement('canvas');
    poster.width = 900;
    poster.height = 1200;
    const ctx = poster.getContext('2d');
    if (!ctx) return;

    // Background card
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, poster.width, poster.height);

    // Emerald accent bar
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, 0, poster.width, 20);

    // Gym Name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(gym.name, 450, 140);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '26px system-ui, -apple-system, sans-serif';
    ctx.fillText('SCAN TO JOIN & PAY INSTANTLY', 450, 195);

    // White QR panel
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(140, 260, 620, 620, 36);
    ctx.fill();

    const img = new Image();
    img.src = qrDataUrl;
    await new Promise((res) => {
      img.onload = res;
    });
    ctx.drawImage(img, 180, 300, 540, 540);

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`/join/${gym.slug}`, 450, 960);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px system-ui, -apple-system, sans-serif';
    ctx.fillText('Instant WhatsApp receipts & renewal reminders', 450, 1020);

    ctx.fillStyle = '#64748b';
    ctx.font = '20px system-ui, -apple-system, sans-serif';
    ctx.fillText('Powered by FitKhata', 450, 1110);

    const a = document.createElement('a');
    a.download = `${gym.slug}-qr-poster.png`;
    a.href = poster.toDataURL('image/png');
    a.click();
  };

  const downloadSvg = () => {
    if (!svgData || !gym) return;
    const blob = new Blob([svgData], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${gym.slug}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">QR Onboarding</h1>
        <p className="text-sm text-slate-500">
          Place this QR code at your front desk so new members self-onboard and get a WhatsApp payment link automatically.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Printable Poster Preview */}
        <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-slate-950 p-8 text-center text-white shadow-elevated lg:col-span-5">
          <div className="h-1.5 w-20 rounded-full bg-emerald-400 mb-6" />
          <h2 className="text-2xl font-extrabold tracking-tight">{gym?.name}</h2>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            Scan to Join
          </p>

          <div className="my-6 rounded-3xl bg-white p-4 shadow-lg">
            <canvas ref={canvasRef} className="block h-[240px] w-[240px]" />
          </div>

          <div className="rounded-full bg-white/10 px-4 py-1.5 font-mono text-xs text-slate-200">
            /join/{gym?.slug}
          </div>
          <p className="mt-4 max-w-xs text-xs text-slate-400">
            Pick your plan, enter WhatsApp number, and receive your checkout link in seconds.
          </p>
        </div>

        {/* Share & Download Controls */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
            <h3 className="text-base font-bold text-slate-900">Public Onboarding Link</h3>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                readOnly
                value={joinUrl}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-700"
              />
              <button
                onClick={copyLink}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
              <a
                href={`/join/${gym?.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Preview
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <button
                onClick={() => void downloadPosterPng()}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Printer className="h-4 w-4" />
                Download Poster (PNG)
              </button>
              <button
                onClick={downloadSvg}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Download Vector (SVG)
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              What happens when a member scans this QR?
            </div>
            <ol className="space-y-3 text-xs text-slate-600">
              {[
                { step: '1', title: 'Mobile-first onboarding form', desc: 'Member selects plan tier, enters name, WhatsApp phone (+91), start date, and optional emergency contact.' },
                { step: '2', title: 'Atomic DB record creation', desc: 'Creates a Member + pending Membership scoped to your gymId with a unique payment link.' },
                { step: '3', title: 'Welcome WhatsApp + Checkout link', desc: 'Triggers the WhatsApp welcome message containing /pay/:token. Once paid, the signed webhook activates the membership.' },
              ].map((item) => (
                <li key={item.step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-bold text-emerald-700">
                    {item.step}
                  </span>
                  <div>
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <p className="mt-0.5 text-slate-500">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
