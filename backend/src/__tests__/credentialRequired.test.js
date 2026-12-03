'use strict';

jest.mock('mqtt', () => ({ connect: jest.fn(() => ({ on: jest.fn(), end: jest.fn() })) }));

describe('kredensial wajib dari env (tanpa fallback)', () => {
  const keep = { ...process.env };
  afterEach(() => { process.env = { ...keep }; });

  test('initMySQL menolak bila MYSQL_PASSWORD kosong', async () => {
    process.env.MYSQL_USER = 'u';
    delete process.env.MYSQL_PASSWORD;
    const { initMySQL } = jest.requireActual('../config/db');
    await expect(initMySQL()).rejects.toThrow(/MYSQL_PASSWORD/);
  });

  test('initMySQL menolak bila MYSQL_USER kosong', async () => {
    process.env.MYSQL_PASSWORD = 'x';
    delete process.env.MYSQL_USER;
    const { initMySQL } = jest.requireActual('../config/db');
    await expect(initMySQL()).rejects.toThrow(/MYSQL_USER/);
  });

  test('initMQTT tidak connect bila MQTT_PASSWORD kosong', async () => {
    delete process.env.MQTT_PASSWORD;
    process.env.MQTT_USER = 'u';
    const mqtt = require('mqtt');
    const { initMQTT } = jest.requireActual('../config/mqtt');
    await initMQTT();
    expect(mqtt.connect).not.toHaveBeenCalled();
  });
});
