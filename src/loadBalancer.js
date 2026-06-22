// Load Balancer
// -----------------------------------------------------------------------------
// Redesigns the original random-node routing strategy. The two provided helpers
// from the task (generateRandomIP + identifyNode) are kept and used as-is; the
// routing decision itself now goes through the consistent-hashing ring.
//
// Features included: health checks, weighted routing, and in-memory metrics.
// Everything is in-memory only and single-threaded, per the task constraints.
// -----------------------------------------------------------------------------
import { HashRing } from "./hashRing.js";

// ---- Provided helper #1: Random IP generator (kept from the task) ----
export function generateRandomIP() {
  return Array.from({ length: 4 }, () => Math.floor(Math.random() * 256)).join(".");
}

// ---- Provided helper #2: Identify which node received the request (kept) ----
export function identifyNode(ip, selectedNode) {
  console.log(`Incoming IP: ${ip} -> Routed to: ${selectedNode}`);
}

export class LoadBalancer {
  constructor(options = {}) {
    const { virtualNodes = 100 } = options;
    this.ring = new HashRing(virtualNodes);

    // node name -> { healthy, weight }
    this.nodeState = new Map();

    // Metrics: per-node request counts + global counters.
    this.metrics = {
      totalRequests: 0,
      rejectedNoHealthyNode: 0,
      perNode: new Map(), // node -> count
    };
  }

  // -- Node management -------------------------------------------------------
  // weight = relative share of traffic. A node with weight 2 gets ~2x the
  // virtual nodes of a weight-1 node, so it owns ~2x the ring and ~2x the load.
  addNode(node, weight = 1) {
    this.nodeState.set(node, { healthy: true, weight });
    this.metrics.perNode.set(node, this.metrics.perNode.get(node) ?? 0);
    this._syncRing();
  }

  removeNode(node) {
    this.nodeState.delete(node);
    this._syncRing();
  }

  // Health check: mark a node up or down. Down nodes leave the ring so traffic
  // fails over to the remaining healthy nodes, then return when healthy again.
  setHealth(node, healthy) {
    const state = this.nodeState.get(node);
    if (!state) return;
    state.healthy = healthy;
    this._syncRing();
  }

  // Rebuild the ring from the set of healthy nodes, honouring weights.
  _syncRing() {
    const fresh = new HashRing(this.ring.virtualNodes);
    for (const [node, state] of this.nodeState) {
      if (!state.healthy) continue;
      // Apply weight by registering the node under weighted virtual labels.
      for (let w = 0; w < state.weight; w++) {
        fresh.addNode(w === 0 ? node : `${node}::w${w}`);
      }
    }
    this.ring = fresh;
  }

  // Map a (possibly weighted) ring label back to the real node name.
  _realNode(label) {
    if (label === null) return null;
    const idx = label.indexOf("::w");
    return idx === -1 ? label : label.slice(0, idx);
  }

  // -- Routing (the redesigned strategy) -------------------------------------
  // Returns { node, status }. status is one of:
  //   "routed" | "no_healthy_node"
  route(ip) {
    this.metrics.totalRequests += 1;

    const label = this.ring.getNode(ip);
    const node = this._realNode(label);

    if (!node) {
      this.metrics.rejectedNoHealthyNode += 1;
      console.log(`Incoming IP: ${ip} -> Rejected: no healthy node`);
      return { node: null, status: "no_healthy_node" };
    }

    this.metrics.perNode.set(node, (this.metrics.perNode.get(node) ?? 0) + 1);

    // Keep the provided identify/log behaviour for every routed request.
    identifyNode(ip, node);

    return { node, status: "routed" };
  }

  getMetrics() {
    return {
      totalRequests: this.metrics.totalRequests,
      rejectedNoHealthyNode: this.metrics.rejectedNoHealthyNode,
      perNode: Object.fromEntries(this.metrics.perNode),
      nodes: [...this.nodeState.entries()].map(([name, s]) => ({
        name,
        healthy: s.healthy,
        weight: s.weight,
      })),
    };
  }
}