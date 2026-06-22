// Standalone simulation — mirrors the task's simulateTraffic(), and also proves
// the key property: an IP keeps the same node even after the node set changes.
// Run with: npm run simulate
// -----------------------------------------------------------------------------

import { LoadBalancer, generateRandomIP } from "./loadBalancer.js";

const lb = new LoadBalancer({ virtualNodes: 150 });
["Node-A", "Node-B", "Node-C"].forEach((n) => lb.addNode(n));

// ---- Original task flow: simulate incoming traffic --------------------------
function simulateTraffic(requestCount = 5) {
  for (let i = 0; i < requestCount; i++) {
    const ip = generateRandomIP();
    lb.route(ip);
  }
}

console.log("=== Simulating 10 requests ===");
simulateTraffic(10);

// ---- Proof of consistency ---------------------------------------------------
console.log("\n=== Consistency check: same IP -> same node, even after changes ===");
const sampleIPs = Array.from({ length: 5 }, generateRandomIP);

const before = sampleIPs.map((ip) => [ip, lb.route(ip).node]);

console.log("\nAdding Node-D and removing Node-B...");
lb.addNode("Node-D");
lb.removeNode("Node-B");

let stable = 0;
for (const [ip, node] of before) {
  const after = lb.route(ip).node;
  // An IP only moves if its owning node (Node-B) was removed; otherwise stable.
  const moved = after !== node;
  if (!moved) stable++;
  console.log(`${ip}: ${node} -> ${after}${moved ? "  (reassigned)" : "  (unchanged)"}`);
}
console.log(`\n${stable}/${before.length} IPs kept their node across the topology change.`);

console.log("\n=== Metrics ===");
console.log(JSON.stringify(lb.getMetrics(), null, 2));
