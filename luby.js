#!/usr/bin/env node
'use strict';

/**
 * Standalone LT-code simulation used while developing the browser demo.
 * Usage: node luby.js "hello world"
 */

const message = process.argv[2];

if (!message) {
  console.error('Usage: node luby.js "message"');
  process.exit(1);
}

const messageLength = message.length;
const messageData = message.split('').map((c, idx) => ({ c, idx }));
const distribution = buildDistribution(messageLength);

const decoded = new Array(messageLength).fill(null);
let reserve = [];
let received = 0;
let attempts = 0;
const maxAttempts = Math.max(1000, messageLength * 100);

while (!isComplete() && attempts < maxAttempts) {
  attempts += 1;

  const packet = encode();
  const duplicate = reserve.some(
    (pending) => pending.data === packet.data && sameIndices(pending.idxList, packet.idxList),
  );
  if (duplicate) continue;

  received += 1;
  decode(packet);
}

if (isComplete()) {
  console.log(`Decoded "${decoded.join('')}" from ${received} packets (message length ${messageLength}).`);
} else {
  console.error(`Could not decode after ${received} packets (message length ${messageLength}).`);
  process.exitCode = 1;
}

function buildDistribution(length) {
  const result = [];
  if (length === 0) return result;

  result.push(1 / length);
  let cumulative = result[0];

  for (let i = 2; i <= length; i += 1) {
    cumulative += 1 / (i * (i - 1));
    result.push(cumulative);
  }

  result[result.length - 1] = 1;
  return result;
}

function degree() {
  const r = Math.random();

  for (let i = 0; i < distribution.length; i += 1) {
    if (r <= distribution[i]) return i + 1;
  }

  return distribution.length;
}

function encode() {
  const sample = sampleSize(messageData, degree());
  let data = 0;

  for (const symbol of sample) {
    data ^= symbol.c.charCodeAt(0);
  }

  return {
    data,
    idxList: sample.map((symbol) => symbol.idx).sort((a, b) => a - b),
  };
}

function decode(packet) {
  // Strip symbols that are already known.
  packet.idxList = packet.idxList.filter((idx) => {
    const value = decoded[idx];
    if (value === null) return true;

    packet.data ^= value.charCodeAt(0);
    return false;
  });

  if (packet.idxList.length === 1) {
    resolve(String.fromCharCode(packet.data), packet.idxList[0]);
  } else if (packet.idxList.length > 1) {
    reserve.push(packet);
  }
}

function resolve(value, idx) {
  if (decoded[idx] !== null) return;

  decoded[idx] = value;

  for (const pending of reserve) {
    if (!pending.idxList.includes(idx)) continue;

    pending.data ^= value.charCodeAt(0);
    pending.idxList = pending.idxList.filter((i) => i !== idx);
  }

  const ready = reserve.filter((packet) => packet.idxList.length === 1);
  reserve = reserve.filter((packet) => packet.idxList.length !== 1);

  for (const packet of ready) {
    resolve(String.fromCharCode(packet.data), packet.idxList[0]);
  }
}

function isComplete() {
  return decoded.every((value) => value !== null);
}

function sameIndices(a, b) {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

/** Randomly sample `count` distinct items from `items` (Fisher-Yates). */
function sampleSize(items, count) {
  const copy = items.slice();
  const size = Math.min(Math.max(count, 0), copy.length);

  for (let i = 0; i < size; i += 1) {
    const j = i + Math.floor(Math.random() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy.slice(0, size);
}
