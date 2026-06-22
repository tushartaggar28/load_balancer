// Express API exposing the load balancer.
// -----------------------------------------------------------------------------
// Endpoints:
//   POST /route            { ip? }            -> route an IP (random IP if omitted)
//   POST /simulate         { count? }         -> generate N random IPs and route them
//   GET  /metrics                             -> request counts per node + totals
//   GET  /nodes                               -> list nodes with health + weight
//   POST /nodes            { name, weight? }  -> add a node
//   DELETE /nodes/:name                       -> remove a node
//   POST /nodes/:name/health { healthy }      -> mark a node up/down
// -----------------------------------------------------------------------------
import express from "express";
import { LoadBalancer, generateRandomIP } from "./loadBalancer.js";

const app = express();
app.use(express.json());

// Serve static frontend files
app.use(express.static("public"));

// Seed the balancer with the three nodes from the task.
const lb = new LoadBalancer({ virtualNodes: 150 });
["Node-A", "Node-B", "Node-C"].forEach((n) => lb.addNode(n));

app.post("/route", (req, res) => {
  const ip = req.body?.ip ?? generateRandomIP();
  const result = lb.route(ip);
  
  const code = result.status === "routed" ? 200 : 503;
  res.status(code).json({ ip, ...result });
});

app.post("/simulate", (req, res) => {
  const count = Number(req.body?.count ?? 10);
  const results = [];

  for (let i = 0; i < count; i++) {
    const ip = generateRandomIP();
    results.push({ ip, ...lb.route(ip) });
  }

  res.json({ count, results });
});

app.get("/metrics", (_req, res) => res.json(lb.getMetrics()));

app.get("/nodes", (_req, res) => res.json(lb.getMetrics().nodes));

app.post("/nodes", (req, res) => {
  const { name, weight = 1 } = req.body ?? {};
  if (!name) return res.status(400).json({ error: "name is required" });
  
  lb.addNode(name, weight);
  res.status(201).json({ added: name, weight });
});

app.delete("/nodes/:name", (req, res) => {
  lb.removeNode(req.params.name);
  res.json({ removed: req.params.name });
});

app.post("/nodes/:name/health", (req, res) => {
  const { healthy } = req.body ?? {};
  lb.setHealth(req.params.name, Boolean(healthy));
  res.json({ node: req.params.name, healthy: Boolean(healthy) });
});

const PORT = process.env.PORT ?? 3000;

// Only listen when run directly, so tests can import the app/balancer cleanly.
if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  app.listen(PORT, () => console.log(`Load balancer API listening on :${PORT}`));
}

export { app, lb };