jest.mock('../config/db', () => ({ getPool: () => ({ execute: jest.fn().mockResolvedValue([[]]) }) }));
const express = require('express');
const request = require('supertest');

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use('/api/auth', require('../routes/auth.routes'));
const login = (username, xff = '9.9.9.9') =>
  request(app).post('/api/auth/login').set('X-Forwarded-For', xff).send({ username, password: 'x' });

test('login limiter: 10 gagal mengunci username itu saja, bukan semua pengguna', async () => {
  for (let i = 0; i < 10; i++) expect((await login('Victim')).status).toBe(401);
  expect((await login('victim')).status).toBe(429); // huruf besar/kecil sama kunci
  expect((await login('other')).status).toBe(401);  // IP sama, username lain tetap boleh
  expect((await login('victim', '8.8.8.8')).status).toBe(401); // IP lain tidak terkunci
});
