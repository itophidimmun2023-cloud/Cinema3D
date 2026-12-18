import crypto from 'crypto';

const hasEsewaCredentials = () =>
  Boolean(process.env.ESEWA_SECRET_KEY && process.env.ESEWA_MERCHANT_CODE);
export const getEsewaMode = () => {
  if (!hasEsewaCredentials()) return 'sandbox';
  return process.env.ESEWA_MODE === 'sandbox' ? 'test' : 'live';
};
export const getEsewaFormUrl = (mode = getEsewaMode()) =>
  process.env.ESEWA_FORM_URL ||
  process.env.ESEWA_GATEWAY_URL ||
  (mode === 'test'
    ? 'https://rc-epay.esewa.com.np/api/epay/main/v2/form'
    : 'https://epay.esewa.com.np/api/epay/main/v2/form');
const getEsewaStatusUrl = (mode) =>
  process.env.ESEWA_STATUS_URL ||
  (mode === 'test'
    ? 'https://rc.esewa.com.np/api/epay/transaction/status/'
    : 'https://epay.esewa.com.np/api/epay/transaction/status/');
const isKhaltiLive = () =>
  Boolean(process.env.KHALTI_SECRET_KEY && process.env.KHALTI_MODE !== 'sandbox');
const getKhaltiApiBase = () =>
  process.env.KHALTI_API_BASE_URL ||
  (process.env.KHALTI_MODE === 'sandbox'
    ? 'https://dev.khalti.com/api/v2/epayment'
    : 'https://a.khalti.com/api/v2/epayment');

export function getPaymentCapabilities(settings = {}) {
  const esewaMode = getEsewaMode();
  const productionAllowsEsewaTest =
    process.env.ESEWA_ALLOW_TEST_MODE_IN_PRODUCTION === 'true';
  const esewaEnabled = settings.esewaEnabled !== false && (
    esewaMode === 'live' ||
    (esewaMode === 'test' &&
      (process.env.NODE_ENV !== 'production' || productionAllowsEsewaTest)) ||
    (esewaMode === 'sandbox' && process.env.NODE_ENV !== 'production')
  );
  const khaltiEnabled =
    settings.khaltiEnabled !== false &&
    (isKhaltiLive() || process.env.NODE_ENV !== 'production');
  const cashAtCounterEnabled = settings.cashAtCounterEnabled !== false;

  return {
    esewa: {
      enabled: esewaEnabled,
      mode: esewaMode,
      label: 'eSewa',
      region: 'Nepal',
    },
    khalti: {
      enabled: khaltiEnabled,
      mode: isKhaltiLive() ? 'live' : 'sandbox',
      label: 'Khalti',
      region: 'Nepal',
    },
    cash: {
      enabled: cashAtCounterEnabled,
      mode: 'counter',
      label: 'Cash at counter',
      region: 'Pay at cinema',
    },
  };
}

export function createEsewaSignature(totalAmount, transactionUuid, productCode, secretKey) {
  const message = `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`;
  return crypto.createHmac('sha256', secretKey).update(message).digest('base64');
}

export async function initiateKhaltiPayment({
  amountNpr,
  bookingRef,
  customer,
  returnUrl,
  websiteUrl,
}) {
  if (!isKhaltiLive()) {
    throw new Error('Khalti live payment is unavailable until KHALTI_SECRET_KEY is configured.');
  }
  const phoneDigits = String(customer.phone).replace(/\D/g, '');
  const customerPhone =
    phoneDigits.length === 13 && phoneDigits.startsWith('977')
      ? phoneDigits.slice(3)
      : phoneDigits;
  if (!/^\d{10}$/.test(customerPhone)) {
    throw new Error('Enter a valid 10-digit Nepal phone number for Khalti checkout.');
  }
  const response = await fetch(`${getKhaltiApiBase()}/initiate/`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      return_url: returnUrl,
      website_url: websiteUrl,
      amount: Math.round(amountNpr * 100),
      purchase_order_id: bookingRef,
      purchase_order_name: `Cinema booking ${bookingRef}`,
      customer_info: {
        name: customer.name,
        email: customer.email,
        phone: customerPhone,
      },
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.pidx || !result.payment_url) {
    throw new Error(result.detail || 'Khalti could not start the payment.');
  }
  return result;
}

export async function verifyPaymentWithProvider(input) {
  const {
    method,
    amountNpr,
    bookingRef,
    providerToken,
    esewaData,
    khaltiPidx,
    esewaEnabled,
    khaltiEnabled,
  } = input;

  if (method === 'esewa' && esewaEnabled === false) {
    return {
      verified: false,
      mode: getEsewaMode(),
      status: 'failed',
      transactionId: '',
      error: 'eSewa is currently disabled by cinema administration.',
    };
  }
  if (method === 'khalti' && khaltiEnabled === false) {
    return {
      verified: false,
      mode: isKhaltiLive() ? 'live' : 'sandbox',
      status: 'failed',
      transactionId: '',
      error: 'Khalti is currently disabled by cinema administration.',
    };
  }

  if (method === 'esewa') {
    const secret = process.env.ESEWA_SECRET_KEY;
    const merchant = process.env.ESEWA_MERCHANT_CODE;
    const esewaMode = getEsewaMode();
    if (esewaMode === 'live' || esewaMode === 'test') {
      if (!esewaData) {
        return {
          verified: false,
          mode: esewaMode,
          status: 'failed',
          transactionId: '',
          error: 'The eSewa payment response is missing.',
        };
      }
      try {
        const decoded = JSON.parse(Buffer.from(esewaData, 'base64').toString('utf8'));
        if (
          String(decoded.transaction_uuid || '') !== String(bookingRef) ||
          Number(decoded.total_amount) !== Number(amountNpr) ||
          String(decoded.product_code || '') !== merchant
        ) {
          return {
            verified: false,
            mode: esewaMode,
            status: 'failed',
            transactionId: '',
            error: 'The eSewa response does not match this booking.',
          };
        }
        const statusBase = getEsewaStatusUrl(esewaMode);
        const statusUrl = new URL(statusBase);
        statusUrl.searchParams.set('product_code', merchant);
        statusUrl.searchParams.set('total_amount', String(amountNpr));
        statusUrl.searchParams.set('transaction_uuid', String(bookingRef));
        const response = await fetch(statusUrl);
        const result = await response.json().catch(() => ({}));
        if (
          response.ok &&
          result.status === 'COMPLETE' &&
          Number(result.total_amount) === Number(amountNpr)
        ) {
          return {
            verified: true,
            mode: esewaMode,
            status: 'verified',
            transactionId: String(result.ref_id || decoded.transaction_code || bookingRef),
            providerResponse: result,
          };
        }
        return {
          verified: false,
          mode: esewaMode,
          status: 'failed',
          transactionId: '',
          providerResponse: result,
          error: 'eSewa has not confirmed this payment.',
        };
      } catch {
        return {
          verified: false,
          mode: esewaMode,
          status: 'failed',
          transactionId: '',
          error: 'Unable to verify the eSewa payment response.',
        };
      }
    }

    if (!providerToken || !providerToken.startsWith('SANDBOX-ESEWA-')) {
      return {
        verified: false,
        mode: 'sandbox',
        status: 'failed',
        transactionId: '',
        error: 'Invalid sandbox verification token for eSewa.',
      };
    }
    return {
      verified: true,
      mode: 'sandbox',
      status: 'verified',
      transactionId: providerToken,
      providerResponse: { sandbox: true, gateway: 'eSewa Sandbox' },
    };
  }

  if (method === 'khalti') {
    if (!isKhaltiLive()) {
      if (!providerToken || !providerToken.startsWith('SANDBOX-KHALTI-')) {
        return {
          verified: false,
          mode: 'sandbox',
          status: 'failed',
          transactionId: '',
          error: 'Invalid sandbox verification token for Khalti.',
        };
      }
      return {
        verified: true,
        mode: 'sandbox',
        status: 'verified',
        transactionId: providerToken,
        providerResponse: { sandbox: true, gateway: 'Khalti Sandbox' },
      };
    }

    if (!khaltiPidx) {
      return {
        verified: false,
        mode: 'live',
        status: 'failed',
        transactionId: '',
        error: 'Khalti payment reference is missing.',
      };
    }
    try {
      const response = await fetch(`${getKhaltiApiBase()}/lookup/`, {
        method: 'POST',
        headers: {
          Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pidx: khaltiPidx }),
      });
      const result = await response.json().catch(() => ({}));
      const verified =
        response.ok &&
        result.status === 'Completed' &&
        Number(result.total_amount) === Math.round(amountNpr * 100) &&
        String(result.purchase_order_id || '') === String(bookingRef);
      if (!verified) {
        return {
          verified: false,
          mode: 'live',
          status: 'failed',
          transactionId: '',
          providerResponse: result,
          error: 'Khalti has not confirmed the full payment for this booking.',
        };
      }
      return {
        verified: true,
        mode: 'live',
        status: 'verified',
        transactionId: String(result.transaction_id || khaltiPidx),
        providerResponse: result,
      };
    } catch {
      return {
        verified: false,
        mode: 'live',
        status: 'failed',
        transactionId: '',
        error: 'Unable to verify the Khalti payment.',
      };
    }
  }

  return {
    verified: false,
    mode: 'sandbox',
    status: 'failed',
    transactionId: '',
    error: 'Unsupported payment method. Choose eSewa or Khalti.',
  };
}
