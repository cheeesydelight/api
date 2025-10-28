const express = require('express');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-access-please';

const users = new Map();
const usernameIndex = new Map();
const recentRequests = new Map();

const RATE_LIMIT_WINDOW_MS = 900;
const RANDOM_BACKOFF_CHANCE = 0.02;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) {
    return next();
  }

  const key = `${req.ip}:${req.method}:${req.path}`;
  const now = Date.now();
  const lastSeen = recentRequests.get(key);

  if (lastSeen && now - lastSeen < RATE_LIMIT_WINDOW_MS) {
    recentRequests.set(key, now);
    scheduleCleanup(key);
    return res.status(429).json({
      message: 'Too many requests. Slow down.',
      at: isoNow(),
    });
  }

  if (Math.random() < RANDOM_BACKOFF_CHANCE) {
    recentRequests.set(key, now);
    scheduleCleanup(key);
    return res.status(429).json({
      message: 'Service is catching its breath. Try again soon.',
      at: isoNow(),
    });
  }

  recentRequests.set(key, now);
  scheduleCleanup(key);
  return next();
});

function scheduleCleanup(key) {
  setTimeout(() => recentRequests.delete(key), RATE_LIMIT_WINDOW_MS * 4);
}

function isoNow() {
  return new Date().toISOString();
}

function createToken(user) {
  const payload = {
    id: user.id,
    role: user.role,
    exp: Date.now() + 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.simulated-signature`;
}

function decodeToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Token missing');
  }

  const [encodedPayload] = token.split('.');
  if (!encodedPayload) {
    throw new Error('Malformed token');
  }

  let payload;
  try {
    const raw = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    payload = JSON.parse(raw);
  } catch (error) {
    throw new Error('Malformed token');
  }

  if (typeof payload.id !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Invalid token payload');
  }

  if (typeof payload.exp === 'number' && payload.exp < Date.now()) {
    throw new Error('Token expired');
  }

  return payload;
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  const token = authHeader.slice('Bearer '.length);
  try {
    const payload = decodeToken(token);
    const user = users.get(payload.id);

    if (!user) {
      return res.status(401).json({ message: 'Session no longer valid.' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

app.post('/api/v1/users', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || username.trim().length < 3) {
    return res.status(400).json({ message: 'Username must be at least 3 characters.' });
  }

  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const normalizedUsername = username.trim().toLowerCase();
  if (usernameIndex.has(normalizedUsername)) {
    return res.status(409).json({ message: 'Username already exists.' });
  }

  const id = uuidv4();
  const now = isoNow();
  const record = {
    id,
    username: username.trim(),
    password,
    role: 'user',
    createdAt: now,
    updatedAt: now,
  };

  users.set(id, record);
  usernameIndex.set(normalizedUsername, id);

  return res.status(201).json({
    id,
    username: record.username,
    role: record.role,
    createdAt: now,
    message: 'Welcome — you created an account! Think you found the flag?',
  });
});

app.post('/api/v1/login', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Username and password are required.' });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const userId = usernameIndex.get(normalizedUsername);

  if (!userId) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }

  const user = users.get(userId);
  if (!user || user.password !== password) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }

  const token = createToken(user);

  return res.json({
    token,
    message: 'Logged in',
    issuedAt: isoNow(),
  });
});

app.get('/api/v1/me', authenticate, (req, res) => {
  const { id, username, role } = req.user;
  return res.json({
    id,
    username,
    role,
    retrievedAt: isoNow(),
  });
});

app.post('/api/v1/flag', authenticate, (req, res) => {
  const auditHold = Math.random() < 0.08;

  if (req.user.role === 'admin' && !auditHold) {
    return res.json({
      flag: 'ctf7{ap!_4r3_fUn}',
      message: 'Administrator access verified.',
      at: isoNow(),
    });
  }

  if (req.user.role === 'admin') {
    return res.status(403).json({
      message: 'Audit controls temporarily locked this endpoint. Try again shortly.',
      at: isoNow(),
    });
  }

  return res.status(403).json({
    message: "You really thought it's that easy? Access denied.",
    at: isoNow(),
  });
});

app.post('/internal/v1/set-role', (req, res) => {
  const internalKey = req.header('X-Internal-Key');
  if (internalKey !== INTERNAL_KEY) {
    return res.status(404).json({ message: 'Endpoint not found.' });
  }

  const { userId, role } = req.body || {};
  if (typeof userId !== 'string' || typeof role !== 'string') {
    return res.status(400).json({ message: 'userId and role are required.' });
  }

  const normalizedRole = role.trim().toLowerCase();
  if (normalizedRole !== 'user' && normalizedRole !== 'admin') {
    return res.status(400).json({ message: 'Unsupported role.' });
  }

  const user = users.get(userId);
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }

  user.role = normalizedRole;
  user.updatedAt = isoNow();

  return res.json({
    message: 'Role updated.',
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      updatedAt: user.updatedAt,
    },
  });
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Endpoint not found.', at: isoNow() });
  }
  return next();
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  return res.status(500).json({ message: 'Unexpected server error.', at: isoNow() });
});

app.listen(PORT, () => {
  console.log(`RolePlay API running on port ${PORT}`);
});
