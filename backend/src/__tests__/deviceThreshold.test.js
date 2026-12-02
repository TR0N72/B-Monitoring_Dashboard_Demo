'use strict';
// C4: device sensor_node yang dibuat lewat API langsung dapat threshold_config default.
const mockExecute = jest.fn();
jest.mock('../services/userGuard', () => ({ resolveUser: async (d) => d, invalidate: () => {} }));
jest.mock('../config/db', () => ({ getPool: () => ({ execute: mockExecute, query: mockExecute }) }));

const request = require('supertest');
const express = require('express');
const { makeToken } = require('./helpers/tokenHelper');

const app = express();
app.use(express.json());
app.use('/api/devices', require('../routes/devices.routes'));
const admin = makeToken('admin');
const thresholdInserts = () => mockExecute.mock.calls.filter((c) => /INSERT IGNORE INTO threshold_config/.test(c[0]));

beforeEach(() => {
  mockExecute.mockReset();
  mockExecute.mockResolvedValue([{ insertId: 7 }]);
});

test('POST sensor_node -> seed 3 ambang default (suhu, salinitas, turbidity)', async () => {
  const res = await request(app).post('/api/devices').set('Authorization', admin)
    .send({ node_id: 'N9', name: 'Node 9' });
  expect(res.status).toBe(201);
  const ins = thresholdInserts();
  expect(ins).toHaveLength(3);
  expect(ins.every((c) => c[1][0] === 7)).toBe(true);
  expect(ins.map((c) => c[1][2]).sort()).toEqual(['salinitas', 'suhu', 'turbidity']);
});

test('POST gateway -> tanpa seed ambang', async () => {
  const res = await request(app).post('/api/devices').set('Authorization', admin)
    .send({ node_id: 'GW9', name: 'GW 9', type: 'gateway' });
  expect(res.status).toBe(201);
  expect(thresholdInserts()).toHaveLength(0);
});
