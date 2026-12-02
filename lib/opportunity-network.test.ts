import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlockedHostname, isPrivateOrReservedAddress } from './opportunity-network';

test('public IPv4 addresses are not mistaken for local addresses', () => {
  assert.equal(isPrivateOrReservedAddress('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedAddress('1.1.1.1'), false);
});

test('private, loopback, link-local, shared and reserved IPv4 ranges are rejected', () => {
  for (const address of ['127.0.0.1', '10.0.0.4', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '198.18.0.1', '203.0.113.10', '224.0.0.1']) {
    assert.equal(isPrivateOrReservedAddress(address), true, address);
  }
});

test('private and special IPv6 ranges are rejected', () => {
  for (const address of ['::1', 'fc00::1', 'fd12::1', 'fe80::1', 'ff02::1', '2001:db8::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateOrReservedAddress(address), true, address);
  }
});

test('local and metadata hostnames are blocked', () => {
  for (const hostname of ['localhost', 'router.local', 'host.internal', 'metadata.google.internal', '127.0.0.1']) {
    assert.equal(isBlockedHostname(hostname), true, hostname);
  }
  assert.equal(isBlockedHostname('example.org'), false);
});
