import express from 'express';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// Default security headers suitable for iframe embedding in preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const COMMISSION_RATE = 0.025; // 2.5% on successfully funded transactions

// Verify server API keys against hashed records created in the merchant portal.
let adminDb: ReturnType<typeof getFirestore> | null = null;
try {
  if (!getApps().length) {
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    initializeApp(rawServiceAccount
      ? { credential: cert(JSON.parse(rawServiceAccount)), projectId: process.env.FIREBASE_PROJECT_ID || 'vispay-d703e' }
      : { credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID || 'vispay-d703e' });
  }
  adminDb = getFirestore();
} catch (error) {
  console.error('Firebase Admin initialization failed. Protected API routes will return 503 until credentials are configured.');
}

async function authenticateMerchantSecret(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = (req.header('authorization') || '').replace('Bearer ', '').trim();
  if (!token || !token.startsWith('vsp_') || !token.includes('_sk_')) {
    res.status(401).json({ error: 'Provide a VisPay secret key using Authorization: Bearer <secret_key>.' });
    return;
  }
  if (!adminDb) {
    res.status(503).json({ error: 'Merchant API authentication is not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON in the server environment.' });
    return;
  }
  try {
    const keyHash = crypto.createHash('sha256').update(token).digest('hex');
    const snapshot = await adminDb.collection('apiKeys').where('keyHash', '==', keyHash).limit(1).get();
    const record = snapshot.docs[0]?.data();
    const environment = token.startsWith('vsp_live_') ? 'live' : 'sandbox';
    if (!record || record.status !== 'active' || record.keyType !== 'secret' || record.environment !== environment) {
      res.status(401).json({ error: 'API key is invalid, revoked, or not authorized for this environment.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Merchant API key verification failed:', error);
    res.status(503).json({ error: 'Unable to verify API key. Check Firebase Admin credentials and Firestore access.' });
  }
}

const PROVIDERS = [
  {
    id: 'credpal',
    name: 'CredPal',
    code: 'CREDPAL',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 10000,
    maxAmount: 5000000,
    maxTenorMonths: 12,
    interestRateMonthly: 0.03,
    providerFeeRate: 0.015,
    approvalRate: 78.4,
    avgFundingTime: '2 - 6 hrs',
    description: 'Consumer credit cards and instant point-of-sale BNPL financing across Nigeria.',
  },
  {
    id: 'credit_direct',
    name: 'Credit Direct',
    code: 'CREDIT_DIRECT',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 25000,
    maxAmount: 10000000,
    maxTenorMonths: 18,
    interestRateMonthly: 0.028,
    providerFeeRate: 0.012,
    approvalRate: 71.2,
    avgFundingTime: 'T+0 / T+1',
    description: 'Salary-backed and retail consumer financing powered by FCMB Group credit rails.',
  },
  {
    id: 'vispay_flex',
    name: 'VisPay Flex',
    code: 'VISPAY_FLEX',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 5000,
    maxAmount: 1500000,
    maxTenorMonths: 6,
    interestRateMonthly: 0.025,
    providerFeeRate: 0.01,
    approvalRate: 82.6,
    avgFundingTime: 'Instant (Sandbox)',
    description: 'Modular adapter slot ready for upcoming African BNPL partners and private-label credit.',
  },
];

const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'VisPay BNPL Orchestration API',
    version: '1.0.0',
    description:
      'Unified Buy Now, Pay Later orchestration API by Visibyl Technologies. Supports hosted checkout creation, multi-lender routing (CredPal, Credit Direct, VisPay Flex), 2.5% commission ledger tracking on funded transactions, hybrid settlements, idempotency keys, and HMAC-SHA256 signed webhooks.',
    contact: {
      name: 'Visibyl Technologies Developer Support',
      email: 'developers@vispay.visibyl.com',
    },
  },
  servers: [
    { url: '/api/v1', description: 'Current VisPay API Server' },
    { url: 'https://api.vispay.visibyl.com/v1', description: 'Production Endpoint (Vercel / API Gateway)' },
  ],
  components: {
    securitySchemes: {
      MerchantSecretKey: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'vsp_live_sk_... or vsp_test_sk_...',
      },
    },
    schemas: {
      CheckoutCalculation: {
        type: 'object',
        required: ['amount', 'providerId', 'tenorMonths'],
        properties: {
          amount: { type: 'number', example: 250000 },
          providerId: { type: 'string', enum: ['credpal', 'credit_direct', 'vispay_flex'] },
          tenorMonths: { type: 'integer', minimum: 1, maximum: 24, example: 6 },
          currency: { type: 'string', enum: ['NGN', 'USD', 'GHS', 'KES'], default: 'NGN' },
        },
      },
      WebhookSignatureRequest: {
        type: 'object',
        required: ['eventType', 'transactionRef', 'amount'],
        properties: {
          eventType: {
            type: 'string',
            enum: [
              'transaction.initiated',
              'transaction.approved',
              'transaction.funded',
              'transaction.declined',
              'transaction.refunded',
              'settlement.paid',
            ],
          },
          transactionRef: { type: 'string', example: 'VSP-TX-902418' },
          amount: { type: 'number', example: 250000 },
          currency: { type: 'string', default: 'NGN' },
          secretHint: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'API health check',
        responses: {
          '200': { description: 'Service healthy' },
        },
      },
    },
    '/providers': {
      get: {
        summary: 'List active BNPL financing providers',
        responses: {
          '200': { description: 'Provider catalog with tenor bounds and fee structure' },
        },
      },
    },
    '/checkout/calculate': {
      post: {
        summary: 'Calculate installment schedule, 2.5% VisPay commission, and hybrid merchant net settlement',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CheckoutCalculation' },
            },
          },
        },
        responses: {
          '200': { description: 'Deterministic server-calculated breakdown' },
          '400': { description: 'Invalid input parameters' },
        },
      },
    },
    '/webhooks/sign-preview': {
      post: {
        summary: 'Generate an HMAC-SHA256 webhook signature preview for integration testing',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/WebhookSignatureRequest' },
            },
          },
        },
        responses: {
          '200': { description: 'Signed sample payload and X-VisPay-Signature header' },
        },
      },
    },
    '/apk-metadata': {
      get: {
        summary: 'Fetch hosted Android APK release metadata',
        responses: {
          '200': { description: 'APK availability, version, size, SHA-256 checksum, and download URL' },
        },
      },
    },
  },
};

// In-memory rate-free health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'vispay-orchestration-api',
    version: '1.0.0',
    commissionRate: COMMISSION_RATE,
  });
});

app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, version: '1.0.0', commissionRate: COMMISSION_RATE });
});

app.get('/api/v1/openapi.json', (_req, res) => {
  res.json(openApiSpec);
});

app.get('/api/v1/providers', (_req, res) => {
  res.json({ providers: PROVIDERS });
});

const calculateSchema = z.object({
  amount: z.number().finite().positive().max(100_000_000),
  providerId: z.enum(['credpal', 'credit_direct', 'vispay_flex']),
  tenorMonths: z.number().int().min(1).max(24),
  currency: z.enum(['NGN', 'USD', 'GHS', 'KES']).default('NGN'),
  instantPercent: z.number().finite().min(0).max(100).default(70),
});

app.post('/api/v1/checkout/calculate', authenticateMerchantSecret, (req, res) => {
  const parsed = calculateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calculation parameters', details: parsed.error.flatten() });
    return;
  }
  const { amount, providerId, tenorMonths, currency, instantPercent } = parsed.data;
  const provider = PROVIDERS.find((p) => p.id === providerId) || PROVIDERS[0];
  const clampedTenor = Math.min(tenorMonths, provider.maxTenorMonths);

  const totalInterest = Math.round(amount * provider.interestRateMonthly * clampedTenor * 100) / 100;
  const totalRepayable = Math.round((amount + totalInterest) * 100) / 100;
  const monthlyInstallment = Math.round((totalRepayable / clampedTenor) * 100) / 100;

  const commissionAmount = Math.round(amount * COMMISSION_RATE * 100) / 100;
  const providerFee = Math.round(amount * provider.providerFeeRate * 100) / 100;
  const netSettlementAmount = Math.max(0, Math.round((amount - commissionAmount - providerFee) * 100) / 100);
  const instantTranche = Math.round(netSettlementAmount * (instantPercent / 100) * 100) / 100;
  const deferredTranche = Math.max(0, Math.round((netSettlementAmount - instantTranche) * 100) / 100);

  res.json({
    currency,
    grossAmount: amount,
    providerId: provider.id,
    providerName: provider.name,
    tenorMonths: clampedTenor,
    interestRateMonthly: provider.interestRateMonthly,
    totalInterest,
    totalRepayable,
    monthlyInstallment,
    commissionRate: COMMISSION_RATE,
    commissionAmount,
    providerFeeRate: provider.providerFeeRate,
    providerFee,
    netSettlementAmount,
    hybridSplit: {
      instantPercent,
      instantTranche,
      deferredTranche,
    },
  });
});

const webhookPreviewSchema = z.object({
  eventType: z.string().min(3).max(64),
  transactionRef: z.string().min(4).max(64).regex(/^[A-Z0-9_\-]+$/),
  amount: z.number().finite().positive().max(100_000_000),
  currency: z.enum(['NGN', 'USD', 'GHS', 'KES']).default('NGN'),
  secretHint: z.string().max(40).optional(),
});

// Ephemeral signing secret strictly for test signature demonstrations; never hardcode credentials
const demoSigningKey = process.env.WEBHOOK_TEST_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

app.post('/api/v1/webhooks/sign-preview', (req, res) => {
  const parsed = webhookPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid webhook preview input' });
    return;
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = {
    id: `evt_${crypto.randomBytes(6).toString('hex')}`,
    type: parsed.data.eventType,
    apiVersion: '2026-01-01',
    createdAt: new Date().toISOString(),
    data: {
      reference: parsed.data.transactionRef,
      currency: parsed.data.currency,
      grossAmount: parsed.data.amount,
      commissionRate: COMMISSION_RATE,
      commissionAmount:
        parsed.data.eventType === 'transaction.funded'
          ? Math.round(parsed.data.amount * COMMISSION_RATE * 100) / 100
          : 0,
      fundingConfirmed: parsed.data.eventType === 'transaction.funded',
    },
  };
  const rawBody = JSON.stringify(payload);
  const signedPayload = `${timestamp}.${rawBody}`;
  const signature = crypto.createHmac('sha256', demoSigningKey).update(signedPayload).digest('hex');

  res.json({
    headers: {
      'Content-Type': 'application/json',
      'X-VisPay-Timestamp': String(timestamp),
      'X-VisPay-Signature': `t=${timestamp},v1=${signature}`,
    },
    payload,
    algorithm: 'HMAC-SHA256',
    note: 'Preview signed with an ephemeral server test key. Production webhooks use each merchant webhook signing secret.',
  });
});

app.get('/api/v1/apk-metadata', (_req, res) => {
  const rawUrl = (process.env.APK_DOWNLOAD_URL || '').trim();
  let safeDownloadUrl: string | null = null;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:') {
        safeDownloadUrl = parsed.toString();
      }
    } catch {
      safeDownloadUrl = null;
    }
  }

  res.json({
    available: Boolean(safeDownloadUrl),
    downloadUrl: safeDownloadUrl,
    version: (process.env.APK_VERSION || '1.0.0').trim(),
    fileSize: (process.env.APK_FILE_SIZE || '').trim() || null,
    sha256: (process.env.APK_SHA256 || '').trim() || null,
    packageId: 'com.visibyl.vispay',
    minAndroidVersion: 'Android 8.0 (API 26)+',
    updatedAt: '2026-12-19',
  });
});

app.get('/api/v1/capacitor-config', (_req, res) => {
  const configPath = path.resolve(process.cwd(), 'capacitor.config.ts');
  if (fs.existsSync(configPath)) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="capacitor.config.ts"');
    res.sendFile(configPath);
    return;
  }
  res.status(404).json({ error: 'Capacitor config not found' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VisPay server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VisPay server:', err);
  process.exit(1);
});
