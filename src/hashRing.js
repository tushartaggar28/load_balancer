// Consistent Hashing Ring
// -----------------------------------------------------------------------------
// This is the "Proper Required Algorithm" that replaces random node selection.
//
// Why consistent hashing?
//   With `nodes[Math.floor(Math.random() * nodes.length)]` the same IP could be
//   routed to a different node on every request, and changing the node count
//   reshuffles *everything*. Consistent hashing fixes both problems:
//
//     1. The same IP always maps to the same node (deterministic routing).
//     2. Adding/removing a node only moves the keys that belonged to that node,
//        leaving every other IP -> node mapping untouched.
//
// How it works:
//   - Each node is placed at multiple points ("virtual nodes") around a circular
//     keyspace (0 .. 2^32-1). Virtual nodes spread load evenly so one node does
//     not get an unfair share of the ring.
//   - To route an IP, we hash it to a point on the ring and walk clockwise to the
//     first node we hit. That node owns the request.
// -----------------------------------------------------------------------------

import { createHash } from "node:crypto";

// Hash any string to an unsigned 32-bit integer position on the ring.
function hash(key) {
  const digest = createHash("md5").update(key).digest();
  // Use the first 4 bytes as a 32-bit unsigned integer.
  return digest.readUInt32BE(0);
}

export class HashRing {
  // virtualNodes = how many points each physical node occupies on the ring.
  // More virtual nodes => smoother, more even distribution.
  constructor(virtualNodes = 100) {
    this.virtualNodes = virtualNodes;
    this.ring = new Map(); // ring position -> node name
    this.sortedPositions = []; // sorted ring positions for binary search
    this.nodes = new Set(); // physical node names currently on the ring
  }

  // Add a physical node. Creates `virtualNodes` points for it on the ring.
  addNode(node) {
    if (this.nodes.has(node)) return;
    this.nodes.add(node);
    for (let i = 0; i < this.virtualNodes; i++) {
      const position = hash(`${node}#${i}`);
      this.ring.set(position, node);
    }
    this._rebuildSortedPositions();
  }

  // Remove a physical node. Only the keys it owned are reassigned; the rest of
  // the IP -> node mappings stay exactly the same.
  removeNode(node) {
    if (!this.nodes.has(node)) return;
    this.nodes.delete(node);
    for (let i = 0; i < this.virtualNodes; i++) {
      const position = hash(`${node}#${i}`);
      this.ring.delete(position);
    }
    this._rebuildSortedPositions();
  }

  // Route a key (an IP) to a node by walking clockwise to the next position.
  getNode(key) {
    if (this.sortedPositions.length === 0) return null;
    const position = hash(key);
    const index = this._findClockwise(position);
    return this.ring.get(this.sortedPositions[index]);
  }

  // Binary search for the first ring position >= the key's position.
  // Wraps around to the start of the ring (the circle) when needed.
  _findClockwise(position) {
    const positions = this.sortedPositions;
    let low = 0;
    let high = positions.length - 1;
    if (position > positions[high]) return 0; // wrap around the circle
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (positions[mid] < position) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  _rebuildSortedPositions() {
    this.sortedPositions = [...this.ring.keys()].sort((a, b) => a - b);
  }

  getNodes() {
    return [...this.nodes];
  }
}
