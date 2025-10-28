const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'roleplay-api-secret';
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'dev-access-please';

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const users = new Map();
const usernameIndex = new Map();

function createToken(user) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      username: user.username,
      role: user.role,
      iat: Date.now(),
    })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

function safeCompare(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);

  if (bufA.length !== bufB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyToken(token) {
  if (!token) {
    throw new Error('Token missing');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  const [header, payload, signature] = parts;
  const expected = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  if (!safeCompare(signature, expected)) {
    throw new Error('Invalid signature');
  }

  const payloadJson = Buffer.from(payload, 'base64url').toString('utf8');
  const data = JSON.parse(payloadJson);

  return data;
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  const token = authHeader.slice(7);
  try {
    const payload = verifyToken(token);
    const user = users.get(payload.sub);

    if (!user) {
      return res.status(401).json({ message: 'Session no longer valid.' });
    }

    req.user = user;
    req.tokenPayload = payload;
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

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const userRecord = {
    id,
    username: username.trim(),
    password,
    role: 'user',
    createdAt,
    updatedAt: createdAt,
  };

  users.set(id, userRecord);
  usernameIndex.set(normalizedUsername, id);

  return res.status(201).json({
    id,
    username: userRecord.username,
    role: userRecord.role,
    createdAt,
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
    issuedAt: new Date().toISOString(),
  });
});

app.get('/api/v1/me', authenticate, (req, res) => {
  const { id, username, role, createdAt, updatedAt } = req.user;
  return res.json({ id, username, role, createdAt, updatedAt });
});

app.post('/api/v1/flag', authenticate, (req, res) => {
  if (req.user.role === 'admin') {
    return res.json({
      flag: 'ctf7{ap!_4r3_fUn}',
      message: 'Administrator access verified.',
    });
  }

  return res.status(403).json({ message: "You really thought it's that easy? Access denied." });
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

  const user = users.get(userId);
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }

  const updatedAt = new Date().toISOString();
  user.role = role;
  user.updatedAt = updatedAt;

  return res.json({
    message: 'Role updated.',
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      updatedAt,
    },
  });
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Endpoint not found.' });
  }
  return next();
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Unexpected server error.' });
});

app.listen(PORT, () => {
  console.log(`RolePlay API running on port ${PORT}`);
});
