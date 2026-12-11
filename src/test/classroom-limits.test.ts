import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { isRateLimited, _ipRateLimits } = require('../server/state.js');
const { getClientIp } = require('../server/utils.js');

type FakeSocket = {
  userId?: string;
  handshake: { address: string; headers: Record<string, string> };
};

function fakeSocket(userId: string | undefined, ip = '203.0.113.7', xff?: string): FakeSocket {
  return {
    userId,
    handshake: { address: ip, headers: xff ? { 'x-forwarded-for': xff } : {} },
  };
}

describe('classroom limits — rate limits are per student, not per school NAT', () => {
  const saved = process.env.TEST_RATE_LIMIT_DISABLE;
  beforeEach(() => {
    delete process.env.TEST_RATE_LIMIT_DISABLE;
    _ipRateLimits.clear();
  });
  afterEach(() => {
    if (saved !== undefined) process.env.TEST_RATE_LIMIT_DISABLE = saved;
  });

  it('two logged-in students behind one IP do not share a move budget', () => {
    const alice = fakeSocket('Alice');
    const bob = fakeSocket('Bob');
    for (let i = 0; i < 60; i++) expect(isRateLimited(alice, 'move', 60, 60000)).toBe(false);
    expect(isRateLimited(alice, 'move', 60, 60000)).toBe(true);
    expect(isRateLimited(bob, 'move', 60, 60000)).toBe(false);
  });

  it('before login, limits fall back to the IP', () => {
    const a = fakeSocket(undefined);
    const b = fakeSocket(undefined);
    for (let i = 0; i < 3; i++) isRateLimited(a, 'login', 3, 60000);
    expect(isRateLimited(b, 'login', 3, 60000)).toBe(true);
  });
});

describe('classroom limits — client IP comes from the proxy hop', () => {
  const saved = process.env.TRUST_PROXY;
  afterEach(() => {
    if (saved !== undefined) process.env.TRUST_PROXY = saved;
    else delete process.env.TRUST_PROXY;
  });

  it('a spoofed leftmost X-Forwarded-For entry is ignored', () => {
    process.env.TRUST_PROXY = 'true';
    expect(getClientIp(fakeSocket('x', '10.0.0.1', '6.6.6.6, 198.51.100.4'))).toBe('198.51.100.4');
  });

  it('CLIENT_IP_HEADER wins over X-Forwarded-For (Render puts internal hops at the right end)', () => {
    process.env.CLIENT_IP_HEADER = 'CF-Connecting-IP';
    process.env.TRUST_PROXY = 'true';
    try {
      const s = fakeSocket('x', '10.0.0.1', '6.6.6.6, 198.51.100.4, 172.71.0.9, 10.1.2.3');
      s.handshake.headers['cf-connecting-ip'] = '198.51.100.4';
      expect(getClientIp(s)).toBe('198.51.100.4');
    } finally {
      delete process.env.CLIENT_IP_HEADER;
    }
  });

  it('CLIENT_IP_HEADER configured but absent falls back instead of failing', () => {
    process.env.CLIENT_IP_HEADER = 'cf-connecting-ip';
    delete process.env.TRUST_PROXY;
    try {
      expect(getClientIp(fakeSocket('x', '10.0.0.1'))).toBe('10.0.0.1');
    } finally {
      delete process.env.CLIENT_IP_HEADER;
    }
  });

  it('without TRUST_PROXY the header is not trusted at all', () => {
    delete process.env.TRUST_PROXY;
    expect(getClientIp(fakeSocket('x', '10.0.0.1', '6.6.6.6'))).toBe('10.0.0.1');
  });
});
