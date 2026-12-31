import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';

/**
 * Repeatable k6 load test modeling:
 *   login -> patient list -> appointment list -> invoice list
 *
 * Usage:
 *   k6 run backend/code/scripts/load-test.js
 *   k6 run -e BASE_URL=http://localhost:3005/api -e TENANT_ID=demo -e VUS=10 -e DURATION=2m backend/code/scripts/load-test.js
 *
 * Note: In production mode AuthController throttles POST /auth/login to 5 req/min/IP
 * unless running against a dev/test instance with throttling relaxed. Set
 * USERNAME / PASSWORD for your target tenant, or pass AUTH_TOKEN to skip per-iteration
 * login when benchmarking read endpoints behind the rate limit.
 */

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3005/api').replace(/\/+$/, '');
const TENANT_ID = __ENV.TENANT_ID || 'demo';
const USERNAME = __ENV.USERNAME || 'demoadmin';
const PASSWORD = __ENV.PASSWORD || 'DemoAdmin@123!';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';
const VUS = Number(__ENV.VUS || 5);
const DURATION = __ENV.DURATION || '1m';
const SLEEP_SECONDS = Number(__ENV.SLEEP_SECONDS || 1);
const P95_THRESHOLD_MS = Number(__ENV.P95_THRESHOLD_MS || 500);
const ERROR_RATE_THRESHOLD = Number(__ENV.ERROR_RATE_THRESHOLD || 0.01);

const loginDuration = new Trend('hms_login_duration', true);
const patientsDuration = new Trend('hms_patients_duration', true);
const appointmentsDuration = new Trend('hms_appointments_duration', true);
const invoicesDuration = new Trend('hms_invoices_duration', true);

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_duration: [`p(95)<${P95_THRESHOLD_MS}`],
    http_req_failed: [`rate<${ERROR_RATE_THRESHOLD}`],
    checks: ['rate>0.99'],
  },
};

function login() {
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username: USERNAME, password: PASSWORD }),
    {
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': TENANT_ID,
      },
      tags: { endpoint: 'auth_login' },
    },
  );
  loginDuration.add(res.timings.duration);

  const ok = check(res, {
    'login status 200': (r) => r.status === 200,
    'login returns accessToken': (r) => {
      try {
        return Boolean(r.json('accessToken'));
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    return null;
  }
  return res.json('accessToken');
}

export default function () {
  let token = AUTH_TOKEN;

  group('login', () => {
    if (!token) {
      token = login();
    }
  });

  if (!token) {
    sleep(SLEEP_SECONDS);
    return;
  }

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': TENANT_ID,
  };

  group('patient list', () => {
    const res = http.get(`${BASE_URL}/patients?page=1&limit=20`, {
      headers: authHeaders,
      tags: { endpoint: 'patients_list' },
    });
    patientsDuration.add(res.timings.duration);
    check(res, {
      'patients status 200': (r) => r.status === 200,
    });
  });

  group('appointment list', () => {
    const res = http.get(`${BASE_URL}/appointments?page=1&limit=20`, {
      headers: authHeaders,
      tags: { endpoint: 'appointments_list' },
    });
    appointmentsDuration.add(res.timings.duration);
    check(res, {
      'appointments status 200': (r) => r.status === 200,
    });
  });

  group('invoice list', () => {
    const res = http.get(`${BASE_URL}/billing/invoices?page=1&limit=20`, {
      headers: authHeaders,
      tags: { endpoint: 'invoices_list' },
    });
    invoicesDuration.add(res.timings.duration);
    check(res, {
      'invoices status 200': (r) => r.status === 200,
    });
  });

  sleep(SLEEP_SECONDS);
}
