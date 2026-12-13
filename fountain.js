/** Luby-transform (LT) fountain code. No external dependencies. */
'use strict';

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

function sameIndices(a, b) {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

class Fountain {
  constructor() {
    this.distributionType = '';
    this.distribution = [];

    // Encoding
    this.message = '';
    this.messageData = null;

    // Decoding
    this.reserve = [];
    this.decodedData = null;

    // Tracking used by the visualization
    this.packetLog = [];
    this.resolveLog = [];
    this.packetId = 0;
  }

  /** Load a new message and reset all decoder state. */
  set(message) {
    this.message = message;
    this.messageData = message.split('').map((c, idx) => ({ c, idx }));
    this.decodedData = message.split('').map((c, idx) => ({ c: null, idx }));
    this.reserve = [];
    this.packetLog = [];
    this.resolveLog = [];
    this.packetId = 0;

    this.computeDistribution();
  }

  finished() {
    return this.decodedData.every((symbol) => symbol.c !== null);
  }

  /** Recompute the simple-soliton degree distribution. */
  computeDistribution() {
    const length = this.message.length;
    this.distribution = [];
    if (length === 0) return;

    this.distribution.push(1 / length);
    let cumulative = this.distribution[0];

    for (let i = 2; i <= length; i += 1) {
      cumulative += 1 / (i * (i - 1));
      this.distribution.push(cumulative);
    }

    this.distribution[this.distribution.length - 1] = 1;
  }

  /** Pick a degree using the simple-soliton distribution. */
  degree() {
    const r = Math.random();

    for (let i = 0; i < this.distribution.length; i += 1) {
      if (r <= this.distribution[i]) return i + 1;
    }

    return this.distribution.length;
  }

  /** Encode a new droplet. */
  encode() {
    if (this.messageData.length === 0) {
      return { data: 0, idxList: [], size: 0 };
    }

    const sample = sampleSize(this.messageData, this.degree());
    let data = 0;

    for (const symbol of sample) {
      data ^= symbol.c.charCodeAt(0);
    }

    const idxList = sample.map((symbol) => symbol.idx).sort((a, b) => a - b);
    return { data, idxList, size: this.messageData.length };
  }

  /** Resolve one symbol and propagate the result through reserved droplets. */
  resolve(value, idx, packetId) {
    if (this.decodedData[idx].c !== null) return;

    this.decodedData[idx].c = value;

    for (const pending of this.reserve) {
      if (!pending.idxList.includes(idx)) continue;

      pending.data ^= value.charCodeAt(0);
      pending.idxList = pending.idxList.filter((i) => i !== idx);
    }

    const newlyResolved = this.reserve.filter((pending) => pending.idxList.length === 1);
    this.reserve = this.reserve.filter((pending) => pending.idxList.length !== 1);

    for (const pending of newlyResolved) {
      const toIdx = pending.idxList[0];
      this.resolveLog.push({
        from: packetId,
        to: pending.packetId,
        fromIdx: idx,
        toIdx,
      });
      this.resolve(String.fromCharCode(pending.data), toIdx, pending.packetId);
    }
  }

  /** Receive and process a single droplet. */
  decode() {
    const packet = this.encode();
    this.resolveLog = [];

    // Ignore droplets that are already waiting in the reserve.
    const duplicate = this.reserve.some(
      (pending) => pending.data === packet.data && sameIndices(pending.idxList, packet.idxList),
    );
    if (duplicate) return;

    packet.packetId = this.packetId;

    // Strip symbols that are already known.
    for (const symbol of this.decodedData) {
      if (symbol.c === null || !packet.idxList.includes(symbol.idx)) continue;

      packet.data ^= symbol.c.charCodeAt(0);
      packet.idxList = packet.idxList.filter((idx) => idx !== symbol.idx);
    }

    if (packet.idxList.length === 0) return;

    if (packet.idxList.length === 1) {
      this.resolve(String.fromCharCode(packet.data), packet.idxList[0], packet.packetId);
    } else {
      this.reserve.push(packet);
    }

    this.packetLog.push({
      packet: { ...packet, idxList: [...packet.idxList] },
      resolve: this.resolveLog,
      decodedData: this.decodedData.map((symbol) => ({ ...symbol })),
    });
    this.packetId += 1;
  }
}

// Classic scripts: make the constructor available to app.js.
window.Fountain = Fountain;
