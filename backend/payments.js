import crypto from 'crypto';

export function getPaymentCapabilities(settings = {}) {
  const cashAtCounterEnabled =
    typeof settings === 'boolean' ? settings : settings.cashAtCounterEnabled !== false;
  const esewaEnabled = typeof settings === 'boolean' || settings.esewaEnabled !== false;
  return {
    esewa: {
      enabled: esewaEnabled,
      mode: process.env.ESEWA_SECRET_KEY && process.env.ESEWA_MERCHANT_CODE ? 'live' : 'sandbox',
      label: 'eSewa Digital Wallet',
      region: 'Nepal Priority',
    },
    cash: {
      enabled: cashAtCounterEnabled,
      mode: 'live',
      label: 'Cash at Counter',
      region: 'Pay at Cinema Box Office',
    },
  };
}

export function createEsewaSignature(totalAmount, transactionUuid, productCode, secretKey) {
  const message = `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`;
  return crypto.createHmac('sha256', secretKey).update(message).digest('base64');
}

export async function verifyPaymentWithProvider(input) {
  const { method, amountNpr, bookingRef, providerToken, esewaData, cashEnabled, esewaEnabled } = input;

  if (method === 'esewa' && esewaEnabled === false) {
    return {
      verified: false,
      mode: 'sandbox',
      status: 'failed',
      transactionId: '',
      providerResponse: {},
      error: 'eSewa is currently disabled by cinema administration.',
    };
  }

  if (method === 'cash') {
    if (!cashEnabled) {
      return {
        verified: false,
        mode: 'live',
        status: 'pending_cash',
        transactionId: '',
        providerResponse: {},
        error: 'Cash at counter is currently disabled by cinema administration.',
      };
    }
    return {
      verified: true,
      mode: 'live',
      status: 'pending_cash',
      transactionId: `CASH-${bookingRef}-${Date.now().toString(36).toUpperCase()}`,
      providerResponse: { note: 'Payable at box office 20 minutes prior to showtime.' },
    };
  }

  if (method === 'esewa') {
    const secret = process.env.ESEWA_SECRET_KEY;
    const merchant = process.env.ESEWA_MERCHANT_CODE;
    if (secret && merchant && esewaData) {
      try {
        const decoded = JSON.parse(Buffer.from(esewaData, 'base64').toString('utf8'));
        const statusUrl = `${process.env.ESEWA_STATUS_URL || 'https://rc-epay.esewa.com.np/api/epay/transaction/status/'}?product_code=${encodeURIComponent(merchant)}&total_amount=${encodeURIComponent(String(amountNpr))}&transaction_uuid=${encodeURIComponent(String(decoded.transaction_uuid || bookingRef))}`;
        const resp = await fetch(statusUrl);
        const json = await resp.json();
        if (json.status === 'COMPLETE' && Number(json.total_amount) === Number(amountNpr)) {
          return {
            verified: true,
            mode: 'live',
            status: 'verified',
            transactionId: String(json.ref_id || decoded.transaction_code || bookingRef),
            providerResponse: json,
          };
        }
        return {
          verified: false,
          mode: 'live',
          status: 'verified',
          transactionId: '',
          providerResponse: json,
          error: 'eSewa server verification did not return COMPLETE.',
        };
      } catch (err) {
        return {
          verified: false,
          mode: 'live',
          status: 'verified',
          transactionId: '',
          providerResponse: {},
          error: err instanceof Error ? err.message : 'eSewa verification failed',
        };
      }
    }

    if (!providerToken || !providerToken.startsWith('SANDBOX-ESEWA-')) {
      return {
        verified: false,
        mode: 'sandbox',
        status: 'verified',
        transactionId: '',
        providerResponse: {},
        error: 'Invalid sandbox verification token for eSewa.',
      };
    }
    return {
      verified: true,
      mode: 'sandbox',
      status: 'verified',
      transactionId: providerToken,
      providerResponse: { sandbox: true, gateway: 'eSewa Sandbox', verifiedAt: new Date().toISOString() },
    };
  }

  return {
    verified: false,
    mode: 'sandbox',
    status: 'verified',
    transactionId: '',
    providerResponse: {},
    error: 'Unsupported payment method.',
  };
}
