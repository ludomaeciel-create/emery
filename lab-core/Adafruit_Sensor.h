// Emery Lab mini core: the sensor event used by Adafruit-style libraries
// (acceleration in m/s², gyro in rad/s, temperature in °C, humidity in %).
// Written for Emery (MIT).
#pragma once
#include "Arduino.h"

#define SENSORS_GRAVITY_STANDARD (9.80665F)
#define SENSORS_GRAVITY_EARTH (9.80665F)
#define SENSORS_DPS_TO_RADS (0.017453293F)

typedef struct {
  union {
    float v[3];
    struct { float x, y, z; };
    struct { float roll, pitch, heading; };
  };
  int8_t status;
  uint8_t reserved[3];
} sensors_vec_t;

typedef struct {
  int32_t version;
  int32_t sensor_id;
  int32_t type;
  int32_t reserved0;
  int32_t timestamp;
  union {
    float data[4];
    sensors_vec_t acceleration;
    sensors_vec_t magnetic;
    sensors_vec_t orientation;
    sensors_vec_t gyro;
    float temperature;
    float distance;
    float light;
    float pressure;
    float relative_humidity;
    float current;
    float voltage;
  };
} sensors_event_t;

typedef struct {
  char name[12];
  int32_t version;
  int32_t sensor_id;
  int32_t type;
  float max_value, min_value, resolution;
  int32_t min_delay;
} sensor_t;
