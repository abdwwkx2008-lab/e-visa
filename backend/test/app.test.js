const request = require('supertest');
const app = require('../src/app');

describe('Smoke tests for backend', () => {
  test('GET /health returns 200 and JSON', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
    expect(res.body.status).toBe('ok');
  });

  test('GET /api/health/supabase returns JSON and valid status code', async () => {
    const res = await request(app).get('/api/health/supabase');
    expect([200, 503]).toContain(res.status);
    expect(typeof res.body).toBe('object');
  });

  test('Unknown route returns 404 json', async () => {
    const res = await request(app).get('/__not_found_test__');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('success', false);
  });
});
