const API = '';

document.addEventListener('DOMContentLoaded', () => {
  refreshMetrics();
  refreshNodes();
});

async function refreshMetrics() {
  try {
    const res = await fetch(`${API}/metrics`);
    const data = await res.json();
    
    document.getElementById('totalRequests').textContent = data.totalRequests || 0;
    document.getElementById('noHealthyNode').textContent = data.rejectedNoHealthyNode || 0;
    
    const perNodeDiv = document.getElementById('perNodeMetrics');
    if (data.perNode && Object.keys(data.perNode).length > 0) {
      let html = '<h3 style="margin: 10px 0;">Per Node:</h3>';
      for (const [node, count] of Object.entries(data.perNode)) {
        html += `<span class="node-stat">${node}: ${count}</span>`;
      }
      perNodeDiv.innerHTML = html;
    } else {
      perNodeDiv.innerHTML = '';
    }
  } catch (err) {
    console.error('Failed to fetch metrics:', err);
  }
}

async function refreshNodes() {
  try {
    const res = await fetch(`${API}/nodes`);
    const nodes = await res.json();
    
    const nodesDiv = document.getElementById('nodesList');
    if (nodes.length === 0) {
      nodesDiv.innerHTML = '<p>No nodes configured</p>';
      return;
    }
    
    let html = '';
    for (const node of nodes) {
      const statusClass = node.healthy ? 'status-healthy' : 'status-unhealthy';
      const statusText = node.healthy ? 'Healthy' : 'Unhealthy';
      const btnText = node.healthy ? 'Mark Down' : 'Mark Up';
      const nextHealth = !node.healthy;
      
      html += `
        <div class="node-item">
          <div class="node-info">
            <span class="node-name">${node.name}</span>
            <span class="node-status ${statusClass}">${statusText}</span>
            <span style="color: #666; font-size: 12px;">(weight: ${node.weight})</span>
          </div>
          <div class="node-actions">
            <button onclick="toggleHealth('${node.name}', ${nextHealth})" class="btn-small">${btnText}</button>
            <button onclick="removeNode('${node.name}')" class="btn-small btn-danger">Remove</button>
          </div>
        </div>
      `;
    }
    nodesDiv.innerHTML = html;
  } catch (err) {
    console.error('Failed to fetch nodes:', err);
  }
}

async function routeIp() {
  const ipInput = document.getElementById('routeIp');
  const resultDiv = document.getElementById('routeResult');
  const ip = ipInput.value.trim();
  
  try {
    const res = await fetch(`${API}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: ip ? JSON.stringify({ ip }) : '{}'
    });
    
    const data = await res.json();
    
    if (res.ok) {
      resultDiv.className = 'result show success';
      resultDiv.innerHTML = `Routed: ${data.ip} → ${data.node}`;
      refreshMetrics();
    } else {
      resultDiv.className = 'result show error';
      resultDiv.innerHTML = `Error: ${data.status}`;
    }
  } catch (err) {
    resultDiv.className = 'result show error';
    resultDiv.innerHTML = `Error: ${err.message}`;
  }
}

async function routeRandomIp() {
  document.getElementById('routeIp').value = '';
  await routeIp();
}

async function simulateTraffic() {
  const countInput = document.getElementById('simulateCount');
  const resultDiv = document.getElementById('simulateResult');
  const count = parseInt(countInput.value) || 10;
  
  try {
    const res = await fetch(`${API}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count })
    });
    
    const data = await res.json();
    refreshMetrics();
    
    const byNode = {};
    data.results.forEach(r => {
      if (r.node) {
        byNode[r.node] = (byNode[r.node] || 0) + 1;
      }
    });
    
    let dist = '';
    for (const [node, cnt] of Object.entries(byNode)) {
      const percent = ((cnt / data.count) * 100).toFixed(1);
      dist += `${node}: ${cnt} (${percent}%)<br>`;
    }
    
    resultDiv.className = 'result show success';
    resultDiv.innerHTML = `Simulated ${data.count} requests<br><br>${dist}`;
  } catch (err) {
    resultDiv.className = 'result show error';
    resultDiv.innerHTML = `Error: ${err.message}`;
  }
}

async function addNode() {
  const nameInput = document.getElementById('newNodeName');
  const weightInput = document.getElementById('newNodeWeight');
  const name = nameInput.value.trim();
  const weight = parseInt(weightInput.value) || 1;
  
  if (!name) {
    alert('Please enter a node name');
    return;
  }
  
  try {
    const res = await fetch(`${API}/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, weight })
    });
    
    if (res.ok) {
      nameInput.value = '';
      weightInput.value = '1';
      refreshNodes();
    } else {
      const data = await res.json();
      alert(`Error: ${data.error}`);
    }
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
}

async function removeNode(name) {
  if (!confirm(`Remove ${name}?`)) return;
  
  try {
    await fetch(`${API}/nodes/${name}`, { method: 'DELETE' });
    refreshNodes();
    refreshMetrics();
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
}

async function toggleHealth(name, healthy) {
  try {
    await fetch(`${API}/nodes/${name}/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ healthy })
    });
    refreshNodes();
    refreshMetrics();
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
}

async function testConsistency() {
  const ipInput = document.getElementById('testIp');
  const resultDiv = document.getElementById('consistencyResult');
  const ip = ipInput.value.trim() || '192.168.1.100';
  
  try {
    const results = [];
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${API}/route`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip })
      });
      const data = await res.json();
      results.push(data.node);
    }
    
    const allSame = results.every(node => node === results[0]);
    
    resultDiv.className = `result show ${allSame ? 'success' : 'error'}`;
    resultDiv.innerHTML = `IP: ${ip}<br>Results: ${results.join(' → ')}<br>${allSame ? 'Consistent!' : 'Inconsistent!'}`;
  } catch (err) {
    resultDiv.className = 'result show error';
    resultDiv.innerHTML = `Error: ${err.message}`;
  }
}