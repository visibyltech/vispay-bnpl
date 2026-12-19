import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Play, Terminal } from 'lucide-react';
import { VisPayLogo } from './VisPayLogo.tsx';

interface ApiDocsViewProps {
  embedded?: boolean;
  onBack?: () => void;
  merchantCode?: string;
}

export function ApiDocsView({ embedded = false, onBack, merchantCode = 'VSP-MCH-XXXXXX' }: ApiDocsViewProps) {
  const [tab, setTab] = useState<'checkout' | 'webhooks' | 'verify' | 'openapi'>('checkout');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openApiJson, setOpenApiJson] = useState<string>('Loading OpenAPI 3.1 specification…');
  const [signResult, setSignResult] = useState<{
    headers: Record<string, string>;
    payload: Record<string, unknown>;
    note: string;
  } | null>(null);
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    fetch('/api/v1/openapi.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setOpenApiJson(JSON.stringify(data, null, 2));
      })
      .catch(() => setOpenApiJson('Unable to load OpenAPI spec from /api/v1/openapi.json'));
  }, []);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const runWebhookPreview = async () => {
    setSigning(true);
    try {
      const res = await fetch('/api/v1/webhooks/sign-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'transaction.funded',
          transactionRef: 'VSP-TX-902418',
          amount: 250000,
          currency: 'NGN',
        }),
      });
      if (res.ok) {
        setSignResult(await res.json());
      }
    } finally {
      setSigning(false);
    }
  };

  const checkoutSnippet = `// 1. Server-side: create a BNPL calculation or checkout session
const response = await fetch('https://your-vispay-domain/api/v1/checkout/calculate', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + process.env.VISPAY_SECRET_KEY,
    'Idempotency-Key': 'ord_902418_attempt_1'
  },
  body: JSON.stringify({
    amount: 250000,
    currency: 'NGN',
    providerId: 'credpal', // 'credpal' | 'credit_direct' | 'vispay_flex'
    tenorMonths: 6,
    merchantCode: '${merchantCode}'
  })
});

const breakdown = await response.json();
// Note: Commission (2.5%) applies ONLY when event === 'transaction.funded'`;

  const webhookSnippet = `import crypto from 'node:crypto';

export function verifyVisPayWebhook(rawBody, signatureHeader, secret) {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => kv.split('='))
  );
  const expected = crypto
    .createHmac('sha256', secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest('hex');

  const sigBuf = Buffer.from(parts.v1 || '', 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}`;

  const content = (
    <div className={embedded ? 'space-y-6' : 'max-w-5xl mx-auto px-5 sm:px-8 py-10 space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0A369D]">Developer Reference · v1</p>
          <h1 className={`${embedded ? 'text-2xl' : 'text-3xl'} font-bold tracking-tight text-slate-900 mt-1`}>
            VisPay API &amp; Integration Guide
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Versioned REST API, idempotency headers, HMAC-SHA256 webhook verification, and OpenAPI 3.1 schema.
          </p>
        </div>
        <a
          href="/api/v1/openapi.json"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 hover:border-[#0A369D] hover:text-[#0A369D] whitespace-nowrap shrink-0"
        >
          <Terminal className="w-3.5 h-3.5" />
          Open Raw OpenAPI JSON
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {[
          { id: 'checkout', label: 'Hosted Checkout' },
          { id: 'webhooks', label: 'Signed Webhooks' },
          { id: 'verify', label: 'Website Button' },
          { id: 'openapi', label: 'OpenAPI 3.1 Spec' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'bg-white text-[#0A369D] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'checkout' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">POST /api/v1/checkout/calculate</h2>
              <p className="text-xs text-slate-500">Calculate installments, 2.5% commission, and hybrid split</p>
            </div>
            <button
              type="button"
              onClick={() => copyText('checkout', checkoutSnippet)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              {copiedId === 'checkout' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'checkout' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto">
            <code>{checkoutSnippet}</code>
          </pre>
        </div>
      )}

      {tab === 'webhooks' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Verify X-VisPay-Signature (Node.js)</h2>
                <p className="text-xs text-slate-500">Reject replayed or tampered events before updating orders</p>
              </div>
              <button
                type="button"
                onClick={() => copyText('webhook', webhookSnippet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                {copiedId === 'webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'webhook' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto">
              <code>{webhookSnippet}</code>
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Live HMAC-SHA256 Signing Simulator</h3>
                <p className="text-xs text-slate-500">Generate a signed sample <span className="font-mono">transaction.funded</span> payload from the server.</p>
              </div>
              <button
                type="button"
                disabled={signing}
                onClick={runWebhookPreview}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {signing ? 'Signing…' : 'Generate Signed Payload'}
              </button>
            </div>
            {signResult && (
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                <code>{JSON.stringify(signResult, null, 2)}</code>
              </pre>
            )}
          </div>
        </div>
      )}

      {tab === 'verify' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Embed "Pay with VisPay" on Your Store</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Create a hosted checkout session inside the Merchant Portal and link customers directly to <span className="font-mono text-slate-900">/?checkout=&lt;SESSION_ID&gt;</span>. Never place secret API keys (<span className="font-mono">vsp_live_sk_...</span>) in client-side HTML or JavaScript.
          </p>
          <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
            <code>{`<a href="https://your-vispay-domain/?checkout=chk_YOUR_SESSION_ID"
   style="display:inline-block;padding:12px 20px;background:#0A369D;color:#fff;border-radius:8px;font-weight:600;text-decoration:none;">
  Pay in Installments with VisPay
</a>`}</code>
          </pre>
        </div>
      )}

      {tab === 'openapi' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">OpenAPI 3.1 Specification</h2>
            <button
              type="button"
              onClick={() => copyText('openapi', openApiJson)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              {copiedId === 'openapi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'openapi' ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed max-h-[480px] overflow-auto">
            <code>{openApiJson}</code>
          </pre>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <VisPayLogo variant="wordmark" />
        <span className="text-xs font-medium text-slate-500">REST API v1</span>
      </header>
      {content}
    </div>
  );
}
