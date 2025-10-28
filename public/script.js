const methodSelect = document.getElementById('method-select');
const pathInput = document.getElementById('path-input');
const headersInput = document.getElementById('headers-input');
const bodyInput = document.getElementById('body-input');
const sendButton = document.getElementById('send-button');
const responseOutput = document.getElementById('response-output');
const statusLine = document.getElementById('status-line');
const docsButton = document.getElementById('docs-button');
const docsModal = document.getElementById('docs-modal');
const closeDocs = document.getElementById('close-docs');
const sessionIndicator = document.getElementById('session-indicator');
const useSessionButton = document.getElementById('use-session');
const formatBodyButton = document.getElementById('format-body');

const LAST_REQUEST_KEY = 'roleplay-last-request';
let storedToken = null;

function syncStoredToken() {
  const token = window.localStorage.getItem('roleplay-token');
  storedToken = token || null;
  if (storedToken) {
    sessionIndicator.textContent = 'Session ready';
    sessionIndicator.classList.add('active');
  } else {
    sessionIndicator.textContent = 'No active session';
    sessionIndicator.classList.remove('active');
  }
}

function storeToken(token) {
  storedToken = token;
  window.localStorage.setItem('roleplay-token', token);
  syncStoredToken();
}

function parseHeaders(raw) {
  const headers = {};
  if (!raw.trim()) {
    return headers;
  }
  raw.split(/\r?\n/).forEach((line) => {
    const idx = line.indexOf(':');
    if (idx === -1) {
      return;
    }
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!key) {
      return;
    }
    headers[key] = value;
  });
  return headers;
}

function buildHeadersString(headers) {
  return Object.entries(headers)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
}

function saveLastRequest() {
  const payload = {
    method: methodSelect.value,
    path: pathInput.value,
    headers: headersInput.value,
    body: bodyInput.value,
  };

  try {
    window.localStorage.setItem(LAST_REQUEST_KEY, JSON.stringify(payload));
  } catch (error) {
    // Swallow storage errors silently
  }
}

function restoreLastRequest() {
  let raw;
  try {
    raw = window.localStorage.getItem(LAST_REQUEST_KEY);
  } catch (error) {
    return;
  }

  if (!raw) {
    return;
  }

  try {
    const payload = JSON.parse(raw);
    const availableMethods = Array.from(methodSelect.options).map((option) => option.value.toUpperCase());

    if (typeof payload.method === 'string') {
      const upperMethod = payload.method.toUpperCase();
      if (availableMethods.includes(upperMethod)) {
        methodSelect.value = upperMethod;
      }
    }

    if (typeof payload.path === 'string') {
      pathInput.value = payload.path;
    }

    if (typeof payload.headers === 'string') {
      headersInput.value = payload.headers;
    }

    if (typeof payload.body === 'string') {
      bodyInput.value = payload.body;
    }
  } catch (error) {
    window.localStorage.removeItem(LAST_REQUEST_KEY);
  }
}

async function sendRequest() {
  const method = methodSelect.value.trim().toUpperCase();
  let path = pathInput.value.trim();
  if (!path.startsWith('http') && !path.startsWith('/')) {
    path = `/${path}`;
  }
  const headers = parseHeaders(headersInput.value);
  const options = { method, headers: { ...headers } };
  let bodyContent = bodyInput.value.trim();

  saveLastRequest();

  if (method !== 'GET' && method !== 'HEAD' && bodyContent) {
    try {
      const parsed = JSON.parse(bodyContent);
      options.body = JSON.stringify(parsed);
      if (!options.headers['Content-Type'] && !options.headers['content-type']) {
        options.headers['Content-Type'] = 'application/json';
      }
    } catch (error) {
      statusLine.textContent = 'Invalid JSON body';
      responseOutput.textContent = JSON.stringify({ error: 'Body must be valid JSON.' }, null, 2);
      return;
    }
  }

  if ((method === 'GET' || method === 'HEAD') && options.body) {
    delete options.body;
  }

  const url = path.startsWith('http') ? path : `${path}`;
  const start = performance.now();

  try {
    const res = await fetch(url, options);
    const elapsed = Math.round(performance.now() - start);
    const text = await res.text();
    let parsedBody = null;

    try {
      parsedBody = text ? JSON.parse(text) : null;
    } catch (error) {
      parsedBody = text || null;
    }

    const headersObj = {};
    res.headers.forEach((value, key) => {
      headersObj[key] = value;
    });

    statusLine.textContent = `${res.status} ${res.statusText || ''} · ${elapsed}ms`;
    responseOutput.textContent = JSON.stringify(
      {
        status: res.status,
        headers: headersObj,
        body: parsedBody,
      },
      null,
      2
    );

    if (parsedBody && parsedBody.token) {
      storeToken(parsedBody.token);
    }
  } catch (error) {
    statusLine.textContent = 'Request failed';
    responseOutput.textContent = JSON.stringify({ error: error.message }, null, 2);
  }
}

docsButton.addEventListener('click', () => {
  docsModal.classList.add('open');
});

closeDocs.addEventListener('click', () => {
  docsModal.classList.remove('open');
});

docsModal.addEventListener('click', (event) => {
  if (event.target === docsModal) {
    docsModal.classList.remove('open');
  }
});

sendButton.addEventListener('click', (event) => {
  event.preventDefault();
  sendRequest();
});

useSessionButton.addEventListener('click', () => {
  if (!storedToken) {
    return;
  }
  const headers = parseHeaders(headersInput.value);
  headers.Authorization = `Bearer ${storedToken}`;
  headersInput.value = buildHeadersString(headers);
  saveLastRequest();
});

formatBodyButton.addEventListener('click', () => {
  const raw = bodyInput.value.trim();
  if (!raw) {
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    bodyInput.value = JSON.stringify(parsed, null, 2);
    saveLastRequest();
  } catch (error) {
    statusLine.textContent = 'Unable to format body';
  }
});

methodSelect.addEventListener('change', saveLastRequest);
pathInput.addEventListener('input', saveLastRequest);
headersInput.addEventListener('input', saveLastRequest);
bodyInput.addEventListener('input', saveLastRequest);

syncStoredToken();
restoreLastRequest();
statusLine.textContent = 'Awaiting request…';
responseOutput.textContent = JSON.stringify({}, null, 2);
