const $ = id => document.getElementById(id);
const result = $('result');
const notice = text => $('status').textContent = text;
function add(tag, text, parent = result) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
const urls = [];
function save(name, data, parent = result) {
  const link = add('a', 'Save ' + name, parent);
  link.download = name;
  link.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], {
    type: 'application/octet-stream'
  }));
  urls.push(link.href);
}
function reset() {
  urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  result.replaceChildren();
  notice('');
}
function files(id) {
  const list = Array.from($(id).files);
  if (!list.length) throw Error('Choose ' + $(id).parentElement.firstChild.textContent.trim().toLowerCase() + ' first.');
  return list;
}
function rows(title, items) {
  if (title) add('h2', title);
  if (!items.length) return;
  const search = add('input', '');
  search.type = 'search';
  search.placeholder = 'Filter results';
  search.setAttribute('aria-label', 'Filter results');
  const list = add('div', '');
  list.id = 'list';
  function draw() {
    const q = search.value.toLowerCase();
    list.replaceChildren();
    const matches = items.filter(([label, info]) => !q || (label + ' ' + info).toLowerCase().includes(q));
    add('p', 'Matches · ' + matches.length.toLocaleString(), list);
    let shown = 0;
    const more = add('button', 'Show more', list);
    function page() {
      for (const [label, info, content] of matches.slice(shown, shown + 80)) {
        const row = add(content != null ? 'details' : 'article', '', list);
        add(content != null ? 'summary' : 'strong', label, row);
        if (info) add('p', info, row);
        if (content != null) row.ontoggle = () => {
          if (row.open && !row.querySelector('pre')) add('pre', typeof content === 'function' ? content() : content, row);
        };
      }
      shown += 80;
      list.append(more);
      more.hidden = shown >= matches.length;
    }
    more.onclick = page;
    page();
  }
  search.oninput = draw;
  draw();
}
async function post(data) {
  const response = await fetch('run', {
    method: 'POST',
    headers: {
      'X-Local-Tool': '1'
    },
    body: data
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error);
  return value;
}
const form = $('form');
form.oninput = reset;
form.onsubmit = async event => {
  event.preventDefault();
  reset();
  const controls = [...form.elements];
  controls.forEach(el => el.disabled = true);
  notice('Working…');
  try {
    await run();
    notice('Done');
  } catch (e) {
    notice(e.message || 'Could not read that file. Try opening it again.');
  } finally {
    controls.forEach(el => el.disabled = false);
  }
};
function read() {
  const points = $('points').value.trim().split(/\r?\n/).map(line => line.trim().split(/[ ,\t]+/).map(Number));
  if (points.length < 2 || points.length > 150 || points.some(p => p.length !== 2 || !p.every(Number.isFinite))) throw Error('Add one X, Z pair per line, with at least two points.');
  return {
    points,
    width: Number($('width').value),
    stripe: Number($('stripe').value)
  };
}
function sketch() {
  const c = $('sketch'),
    ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  try {
    const {
      points,
      width,
      stripe
    } = read();
    const xs = points.map(p => p[0]),
      zs = points.map(p => p[1]);
    const x = Math.min(...xs),
      z = Math.min(...zs),
      w = Math.max(...xs) - x,
      h = Math.max(...zs) - z;
    const scale = Math.min(800 / (w + width + 5), 225 / (h + width + 5));
    ctx.save();
    ctx.translate(420 - (x + w / 2) * scale, 130 - (z + h / 2) * scale);
    ctx.scale(scale, scale);
    ctx.beginPath();
    points.forEach(([a, b]) => ctx.lineTo(a, b));
    ctx.lineJoin = 'round';
    for (const [size, color, dash] of [[width + 3, '#8493a7', []], [width + 2, '#fff', []], [width + 2, '#eb4747', [stripe, stripe]], [width, '#343c48', []], [.15, '#afbbcc', [2, 3]]]) {
      ctx.lineWidth = size;
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    ctx.restore();
  } catch {}
}
form.addEventListener('input', sketch);
sketch();
async function run() {
  const output = await post(JSON.stringify(read()));
  add('h2', output.triangles.toLocaleString() + ' triangles · ' + output.meshes + ' meshes');
  add('p', 'The GLB contains the rails and kerbs. The grey road in the sketch is a guide.');
  save('track.glb', new Blob([Uint8Array.from(atob(output.glb), c => c.charCodeAt(0))]));
}

$('quit').onclick = async () => {
  if ($('run').disabled) return notice('Wait for the current job to finish.');
  try {
    const response = await fetch('quit',{method:'POST',headers:{'X-Local-Tool':'1'}});
    if (!response.ok) return notice('Please try again in a moment.');
    reset();
    document.querySelector('main').textContent = 'Closed. You can close this tab now.';
  } catch {
    notice('Check the app window. If it is still open, press Ctrl+C there.');
  }
};
