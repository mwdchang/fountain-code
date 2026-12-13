'use strict';

(() => {
  const WIDTH = 320;
  const HEIGHT = 300;
  const RADIUS = 11;
  const MAX_PACKETS_PER_CHARACTER = 10;

  const form = document.getElementById('controls');
  const input = document.getElementById('message');
  const status = document.getElementById('status');
  const table = d3.select('#packets');
  const svg = d3.select('#graph');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fountain = new Fountain();
  let simulation = null;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run();
  });

  input.value = 'Hello world';
  run();

  function run() {
    const message = input.value;

    if (message.trim().length === 0) {
      setStatus('Enter a message to encode.', 'idle');
      return;
    }

    fountain.set(message);

    let packets = 0;
    const maxPackets = Math.max(1, message.length * MAX_PACKETS_PER_CHARACTER);

    while (!fountain.finished() && packets < maxPackets) {
      fountain.decode();
      packets += 1;
    }

    if (fountain.finished()) {
      const plural = packets === 1 ? '' : 's';
      setStatus(`Decoded ${message.length} characters in ${packets} packet${plural}.`, 'success');
    } else {
      setStatus(`Could not fully decode after ${packets} packets. Try again or use a different message.`, 'failure');
    }

    renderTable(message);
    renderGraph(message);
  }

  function setStatus(text, state) {
    status.textContent = text;
    status.dataset.state = state;
  }

  function renderTable(message) {
    table.selectAll('*').remove();

    const columns = Math.max(message.length, 1);
    const head = table.append('thead');
    const header = head.append('tr');

    header.append('th').attr('colspan', columns).attr('scope', 'col').text('Packet');
    header.append('th').attr('class', 'spacer');
    header.append('th').attr('colspan', columns).attr('scope', 'col').text('Decoded');

    const rows = table
      .append('tbody')
      .selectAll('tr')
      .data(fountain.packetLog)
      .join('tr')
      .attr('class', 'row');

    rows.each(function (entry) {
      const row = d3.select(this);
      const { packet, resolve, decodedData } = entry;

      // First matching state wins, matching the visualisation's original precedence.
      const states = new Map();
      for (const step of resolve) {
        if (!states.has(step.fromIdx)) states.set(step.fromIdx, 'from');
        if (!states.has(step.toIdx)) states.set(step.toIdx, 'to');
      }
      if (packet.idxList.length === 1 && !states.has(packet.idxList[0])) {
        states.set(packet.idxList[0], 'immediate');
      }

      const packetIndices = new Set(packet.idxList);

      for (let idx = 0; idx < decodedData.length; idx += 1) {
        const symbol = packetIndices.has(idx) ? (decodedData[idx].c ?? '?') : '';
        row.append('td').attr('class', 'packet').text(symbol);
      }

      row.append('td').attr('class', 'spacer');

      decodedData.forEach((symbol, idx) => {
        const state = states.get(idx);
        row
          .append('td')
          .attr('class', state ? `decoded ${state}` : 'decoded')
          .attr('title', `Symbol ${idx}`)
          .text(symbol.c ?? '');
      });
    });
  }

  function renderGraph(message) {
    if (simulation) simulation.stop();
    svg.selectAll('*').remove();

    const nodes = message.split('').map((name, id) => ({
      id,
      name,
      isResolver: false,
      isResolvee: false,
      isImmediate: false,
    }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const links = [];

    for (const entry of fountain.packetLog) {
      const { packet, resolve } = entry;

      if (packet.idxList.length === 1) {
        byId.get(packet.idxList[0]).isImmediate = true;
      }

      for (const step of resolve) {
        byId.get(step.fromIdx).isResolver = true;
        byId.get(step.toIdx).isResolvee = true;
        links.push({ source: step.fromIdx, target: step.toIdx });
      }
    }

    svg.attr('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);

    const link = svg
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke-width', 1.5);

    const node = svg
      .append('g')
      .attr('class', 'nodes')
      .selectAll('circle')
      .data(nodes)
      .join('circle')
      .attr('r', RADIUS)
      .attr('class', nodeClass);

    const label = svg
      .append('g')
      .selectAll('text')
      .data(nodes)
      .join('text')
      .attr('class', (d) => (d.isResolver || d.isImmediate ? 'node-label on-colour' : 'node-label'))
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .text((d) => d.name);

    simulation = d3
      .forceSimulation(nodes)
      .force('link', d3.forceLink(links).id((d) => d.id).distance(36).strength(0.9))
      .force('charge', d3.forceManyBody().strength(-140))
      .force('center', d3.forceCenter(WIDTH / 2, HEIGHT / 2))
      .force('collide', d3.forceCollide(RADIUS + 2))
      .on('tick', ticked);

    if (reduceMotion) {
      simulation.tick(300);
      simulation.stop();
      ticked();
    }

    function ticked() {
      for (const d of nodes) {
        d.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, d.x));
        d.y = Math.max(RADIUS, Math.min(HEIGHT - RADIUS, d.y));
      }

      node.attr('cx', (d) => d.x).attr('cy', (d) => d.y);
      label.attr('x', (d) => d.x).attr('y', (d) => d.y);
      link
        .attr('x1', (d) => d.source.x)
        .attr('y1', (d) => d.source.y)
        .attr('x2', (d) => d.target.x)
        .attr('y2', (d) => d.target.y);
    }
  }

  function nodeClass(node) {
    const classes = ['node'];
    if (node.isImmediate) classes.push('is-immediate');
    if (node.isResolver) classes.push('is-resolver');
    if (node.isResolvee) classes.push('is-resolvee');
    return classes.join(' ');
  }
})();
