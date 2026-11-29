// Emery Lab mini core: MPU-6050 accelerometer + gyroscope on I2C, used like the
// Adafruit library: mpu.begin(); mpu.getEvent(&a, &g, &temp); a.acceleration.x
// (m/s²), g.gyro.x (rad/s), temp.temperature (°C). Raw Wire code on registers
// 0x3B–0x48 works too. Written for Emery (MIT) from the register map.
#pragma once
#include "lab_i2c.h"
#include "Adafruit_Sensor.h"

#define MPU6050_I2CADDR_DEFAULT 0x68
typedef enum { MPU6050_RANGE_2_G = 0, MPU6050_RANGE_4_G, MPU6050_RANGE_8_G, MPU6050_RANGE_16_G } mpu6050_accel_range_t;
typedef enum { MPU6050_RANGE_250_DEG = 0, MPU6050_RANGE_500_DEG, MPU6050_RANGE_1000_DEG, MPU6050_RANGE_2000_DEG } mpu6050_gyro_range_t;
typedef enum { MPU6050_BAND_260_HZ = 0, MPU6050_BAND_184_HZ, MPU6050_BAND_94_HZ, MPU6050_BAND_44_HZ, MPU6050_BAND_21_HZ, MPU6050_BAND_10_HZ, MPU6050_BAND_5_HZ } mpu6050_bandwidth_t;

class Adafruit_MPU6050 {
public:
  /** true if an MPU-6050 answered (WHO_AM_I = 0x68). */
  bool begin(uint8_t a = MPU6050_I2CADDR_DEFAULT, void* = nullptr, int32_t = 0) {
    addr = a;
    Wire.begin();
    uint8_t who = 0;
    if (!labI2cRead(addr, 0x75, &who, 1) || who != 0x68) return false;
    labI2cWrite8(addr, 0x6B, 0x00); // wake up
    setAccelerometerRange(MPU6050_RANGE_2_G);
    setGyroRange(MPU6050_RANGE_500_DEG);
    return true;
  }
  void setAccelerometerRange(mpu6050_accel_range_t r) { arange = r; labI2cWrite8(addr, 0x1C, r << 3); }
  mpu6050_accel_range_t getAccelerometerRange() { return arange; }
  void setGyroRange(mpu6050_gyro_range_t r) { grange = r; labI2cWrite8(addr, 0x1B, r << 3); }
  mpu6050_gyro_range_t getGyroRange() { return grange; }
  void setFilterBandwidth(mpu6050_bandwidth_t b) { labI2cWrite8(addr, 0x1A, b); }
  bool getEvent(sensors_event_t* a, sensors_event_t* g, sensors_event_t* t) {
    uint8_t b[14];
    if (!labI2cRead(addr, 0x3B, b, 14)) return false;
    int16_t r[7];
    for (uint8_t i = 0; i < 7; i++) r[i] = (int16_t)(((uint16_t)b[i * 2] << 8) | b[i * 2 + 1]);
    float aLsb = 16384.0f / (1 << arange), gLsb = 131.0f / (1 << grange);
    if (a) { a->acceleration.x = r[0] / aLsb * SENSORS_GRAVITY_STANDARD; a->acceleration.y = r[1] / aLsb * SENSORS_GRAVITY_STANDARD; a->acceleration.z = r[2] / aLsb * SENSORS_GRAVITY_STANDARD; }
    if (t) t->temperature = r[3] / 340.0f + 36.53f;
    if (g) { g->gyro.x = r[4] / gLsb * SENSORS_DPS_TO_RADS; g->gyro.y = r[5] / gLsb * SENSORS_DPS_TO_RADS; g->gyro.z = r[6] / gLsb * SENSORS_DPS_TO_RADS; }
    return true;
  }
private:
  uint8_t addr = MPU6050_I2CADDR_DEFAULT;
  mpu6050_accel_range_t arange = MPU6050_RANGE_2_G;
  mpu6050_gyro_range_t grange = MPU6050_RANGE_500_DEG;
};
