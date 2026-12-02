'use strict';
// C1: reset emergency tak menulis log audit bila ditolak (409). C2: /command jujur saat MQTT putus (503).
const mockExecute = jest.fn();
const mockPublish = jest.fn();
jest.mock('../services/userGuard', () => ({ resolveUser: async (d) => d, invalidate: () => {} }));
jest.mock('../config/db', () => ({ getPool: () => ({ execute: mockExecute, query: mockExecute }) }));
jest.mock('../config/mqtt', () => ({ publishMQTT: (...a) => mockPublish(...a) }));
jest.mock('../config/telegramQueue', () => ({ getQueueStatus: () => ({}), sendEmergency: jest.fn(), sendAlert: jest.fn() }));

const request = require('supertest');
const express = require('express');
const { makeToken } = require('./helpers/tokenHelper');
const es = require('../services/emergencyState');

const app = express();
app.use(express.json());
app.use('/api/actuator', require('../routes/actuator.routes'));
const admin = makeToken('admin');
const sqls = () => mockExecute.mock.calls.map((c) => c[0]);

beforeEach(() => {
  mockExecute.mockReset();
  mockPublish.mockReset();
  mockExecute.mockImplementation(async (sql) =>
    /FROM devices/.test(sql) ? [[{ id: 1, node_id: 'N1', name: 'Node 1' }]] : [{ insertId: 9 }]);
  es.resetEmergencyState(1, true);
  mockExecute.mockClear();
});

describe('C1 emergency reset', () => {
  test('mesin masih bergetar -> 409 dan TIDAK ada log alert_logs', async () => {
    const s = es.getDeviceState(1);
    s.lastVibratingAt = Date.now();
    s.isCurrentlyVibrating = true;
    const res = await request(app).post('/api/actuator/emergency/reset/1').set('Authorization', admin);
    expect(res.status).toBe(409);
    expect(sqls().some((q) => /alert_logs/.test(q))).toBe(false);
  });

  test('mesin sudah mati -> 200 dan satu log alert_logs', async () => {
    const s = es.getDeviceState(1);
    s.lastVibratingAt = Date.now();
    s.isCurrentlyVibrating = false;
    const res = await request(app).post('/api/actuator/emergency/reset/1').set('Authorization', admin);
    expect(res.status).toBe(200);
    expect(sqls().filter((q) => /INSERT INTO alert_logs/.test(q))).toHaveLength(1);
  });
});

describe('C2 /command saat MQTT putus', () => {
  const send = () => request(app).post('/api/actuator/command').set('Authorization', admin)
    .send({ device_id: 1, aksi: 'PUMP_ENGINE_START' });

  test('publish gagal -> 503 dan log ditandai mqtt_offline', async () => {
    mockPublish.mockReturnValue(false);
    const res = await send();
    expect(res.status).toBe(503);
    expect(res.body.command_id).toBe(9);
    expect(sqls().some((q) => /UPDATE actuator_logs SET status = 'mqtt_offline'/.test(q))).toBe(true);
  });

  test('publish berhasil -> 202 tanpa penanda offline', async () => {
    mockPublish.mockReturnValue(true);
    const res = await send();
    expect(res.status).toBe(202);
    expect(sqls().some((q) => /mqtt_offline/.test(q))).toBe(false);
  });
});
