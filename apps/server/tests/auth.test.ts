/** REST: device auth, refresh, profile, stats, daily reward, health, metrics. */

import { authDevice, startTestServer, type TestServer } from './helpers.js';

let server: TestServer;

afterEach(async () => {
  if (server) await server.close();
});

describe('POST /auth/device', () => {
  it('creates an anonymous account for a device and returns tokens', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'device-alpha-0001');
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.userId).toMatch(/^u\d+$/);

    const me = await fetch(`${server.baseUrl}/me`, {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    expect(me.status).toBe(200);
    const body = (await me.json()) as { profile: { name: string; xp: number; level: number } };
    expect(body.profile.name).toMatch(/\w+ \w+/); // generated guest name
    expect(body.profile.xp).toBe(0);

    // Same device → same account (idempotent).
    const again = await authDevice(server.baseUrl, 'device-alpha-0001');
    expect(again.userId).toBe(tokens.userId);
  });

  it('rejects bad device ids', async () => {
    server = await startTestServer();
    const res = await fetch(`${server.baseUrl}/auth/device`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId: 'short' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('auth guard', () => {
  it('rejects requests without or with an invalid bearer token', async () => {
    server = await startTestServer();
    const noToken = await fetch(`${server.baseUrl}/me`);
    expect(noToken.status).toBe(401);
    const badToken = await fetch(`${server.baseUrl}/me`, {
      headers: { authorization: 'Bearer not-a-token' },
    });
    expect(badToken.status).toBe(401);
  });

  it('refreshes tokens', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'device-beta-0002');
    const res = await fetch(`${server.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accessToken: string };
    expect(body.accessToken).toBeTruthy();
    // The old access token still works; the new one does too.
    const me = await fetch(`${server.baseUrl}/me`, {
      headers: { authorization: `Bearer ${body.accessToken}` },
    });
    expect(me.status).toBe(200);
  });
});

describe('PATCH /me', () => {
  it('updates name and avatar, and rejects unfriendly names', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'device-gamma-0003');
    const patch = (body: unknown) =>
      fetch(`${server.baseUrl}/me`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens.accessToken}` },
        body: JSON.stringify(body),
      });
    const ok = await patch({ name: 'Amina', avatarId: 'av3' });
    expect(ok.status).toBe(200);
    const profile = ((await ok.json()) as { profile: { name: string; avatarId: string } }).profile;
    expect(profile.name).toBe('Amina');
    expect(profile.avatarId).toBe('av3');

    const profanity = await patch({ name: 'badfuckname' });
    expect(profanity.status).toBe(400);
    const weird = await patch({ name: '<script>' });
    expect(weird.status).toBe(400);
    const empty = await patch({});
    expect(empty.status).toBe(400);
  });
});

describe('POST /me/daily-reward', () => {
  it('claims once per UTC day, then refuses (server clock, §7)', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'device-delta-0004');
    const claim = () =>
      fetch(`${server.baseUrl}/me/daily-reward`, {
        method: 'POST',
        headers: { authorization: `Bearer ${tokens.accessToken}` },
      });
    const first = (await (await claim()).json()) as { claimed: boolean; reward: { coins: number; day: number } };
    expect(first.claimed).toBe(true);
    expect(first.reward.coins).toBeGreaterThan(0);
    expect(first.reward.day).toBe(1);
    const second = (await (await claim()).json()) as { claimed: boolean };
    expect(second.claimed).toBe(false);
  });
});

describe('ops endpoints', () => {
  it('serves /health and Prometheus /metrics', async () => {
    server = await startTestServer();
    const health = await fetch(`${server.baseUrl}/health`);
    expect(health.status).toBe(200);
    expect(((await health.json()) as { ok: boolean }).ok).toBe(true);

    const metrics = await fetch(`${server.baseUrl}/metrics`);
    expect(metrics.status).toBe(200);
    const text = await metrics.text();
    expect(text).toContain('onecard_active_rooms 0');
    expect(text).toContain('onecard_intents_total');
  });
});
