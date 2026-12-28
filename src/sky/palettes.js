/** Light, sky and paper stock for each place. Colours are sRGB hex; strengths are linear multipliers. */
export const PALETTES = Object.freeze({
  city: {
    skyTop: 0x78a9c9, skyMid: 0xf0d8ac, skyLow: 0xffdd98, sunGlow: [0xffb765, 0.85], sunDisc: 0xfff1bd, sunView: [0.44, 0.17, -1], sun: [0.6, 0.6, 0.52],
    sunCol: [0xffe0b0, 1.7], ambSky: [0xd4def0, 0.98], ambGround: [0xe8b48c, 0.72], night: 0.05, fog: 0.0031,
    waterA: 0x2f7f9c, waterB: 0x63b3bd, cloud: 0xfff6e4, cloudShade: 0xf1cfa5, clouds: 1, stars: 0, aurora: 0, moon: 0,
    ridges: [0xc7cfc9, 0xa9bfc4, 0x86a7b0, 0x6f978f], ridge: [0.75, 0.35, 0, 1.0],
  },
  harbor: {
    skyTop: 0x4f9fcb, skyMid: 0xb5dfe8, skyLow: 0xfbf0d0, sunGlow: [0xfff0c0, 0.7], sunDisc: 0xfffbe4, sunView: [-0.4, 0.34, -1], sun: [-0.55, 0.72, 0.32],
    sunCol: [0xfff0d2, 1.85], ambSky: [0xbfe2f5, 0.95], ambGround: [0x7fc0cc, 0.55], night: 0, fog: 0.0029,
    waterA: 0x1f86a3, waterB: 0x59c1c4, cloud: 0xffffff, cloudShade: 0xc5dfe9, clouds: 1.1, stars: 0, aurora: 0, moon: 0,
    ridges: [0xb9dbe2, 0x93c5d0, 0x6faebb, 0x4f97a4], ridge: [0.35, 0.6, 0, 0.75],
  },
  storm: {
    skyTop: 0x352f55, skyMid: 0x7b6a98, skyLow: 0xdcae9e, sunGlow: [0xffa98a, 0.4], sunDisc: 0xf2c6ad, sunView: [0.55, 0.1, -1], sun: [0.5, 0.7, 0.42],
    sunCol: [0xdcc4e6, 1.2], ambSky: [0xa79bd0, 0.9], ambGround: [0x7a5c78, 0.55], night: 0.55, fog: 0.0041,
    waterA: 0x3b3560, waterB: 0x6b5c92, cloud: 0x8c7da8, cloudShade: 0x4a4169, clouds: 1.5, stars: 0, aurora: 0, moon: 0,
    ridges: [0x8f7ca3, 0x715f8c, 0x584a75, 0x43385f], ridge: [0.5, 0, 0.7, 1.05],
  },
  sunset: {
    skyTop: 0x5a5e97, skyMid: 0xf0875b, skyLow: 0xffd074, sunGlow: [0xff8a3c, 1.15], sunDisc: 0xfff0a8, sunView: [-0.14, 0.09, -1], sun: [-0.7, 0.5, 0.34],
    sunCol: [0xffc07a, 2.0], ambSky: [0xd9a9b8, 0.75], ambGround: [0xc96f4a, 0.55], night: 0.2, fog: 0.0031,
    waterA: 0xc4643f, waterB: 0xf2a65a, cloud: 0xffd9a8, cloudShade: 0xd9736a, clouds: 1, stars: 0.12, aurora: 0, moon: 0,
    ridges: [0xe59a72, 0xcf7560, 0xad5757, 0x86434f], ridge: [0.2, 0.25, 0.75, 1.1],
  },
  aurora: {
    skyTop: 0x0f1a44, skyMid: 0x274c80, skyLow: 0x79b7bd, sunGlow: [0x7fe8d0, 0.28], sunDisc: 0xe9fbff, sunView: [0.5, 0.42, -1], sun: [0.46, 0.76, 0.36],
    sunCol: [0xb4d8ff, 1.2], ambSky: [0x7fb0dc, 0.8], ambGround: [0x4a6fa0, 0.6], night: 0.95, fog: 0.0032,
    waterA: 0x2c5b86, waterB: 0x7fbfd2, cloud: 0x5f86ae, cloudShade: 0x2c4a78, clouds: 0.45, stars: 0.9, aurora: 1, moon: 1,
    ridges: [0x6d9dbb, 0x4f80a8, 0x38628f, 0x294b76], ridge: [1.0, 0, 0, 1.35],
  },
  midnight: {
    skyTop: 0x120f33, skyMid: 0x382c66, skyLow: 0xa8668f, sunGlow: [0xff9fb0, 0.4], sunDisc: 0xfff3d6, sunView: [-0.34, 0.3, -1], sun: [-0.4, 0.8, 0.36],
    sunCol: [0xb9b4ff, 1.05], ambSky: [0x8a80cf, 0.72], ambGround: [0x7d4f82, 0.5], night: 1, fog: 0.0033,
    waterA: 0x231f55, waterB: 0x54479a, cloud: 0x6a5a9c, cloudShade: 0x342b63, clouds: 0.6, stars: 1, aurora: 0, moon: 1,
    ridges: [0x7a5a92, 0x5b4682, 0x43366e, 0x302858], ridge: [0.6, 0.4, 0, 1.0],
  },
  dawn: {
    skyTop: 0x86a6dc, skyMid: 0xf5bfc0, skyLow: 0xffefc9, sunGlow: [0xffc79a, 0.9], sunDisc: 0xffffff, sunView: [0.12, 0.2, -1], sun: [0.55, 0.66, 0.36],
    sunCol: [0xffe6cf, 1.7], ambSky: [0xd3d2f2, 1.0], ambGround: [0xf3b7a8, 0.7], night: 0, fog: 0.0030,
    waterA: 0xe3a9b4, waterB: 0xf8d9d0, cloud: 0xffffff, cloudShade: 0xf2b9b4, clouds: 1.4, stars: 0, aurora: 0, moon: 0,
    ridges: [0xf6d3cf, 0xe9bcc6, 0xcfa9c6, 0xb39ac4], ridge: [0.1, 0.9, 0, 0.9],
  },
  // roof: no stars or moon in here. keep: how much of its own colour it holds on to at other hours.
  reef: {
    skyTop: 0xa5efe2, skyMid: 0x3fb3c0, skyLow: 0x2b8aa6, sunGlow: [0xc8fff0, 0.75], sunDisc: 0xeafff4, sunView: [-0.2, 0.62, -1], sun: [-0.3, 0.86, 0.34],
    sunCol: [0xfff4e0, 1.42], ambSky: [0xb4e0ea, 0.94], ambGround: [0x9fb8c8, 0.66], night: 0.12, fog: 0.0046,
    waterA: 0x2f8fa0, waterB: 0x8fcfc0, cloud: 0x7fd0d4, cloudShade: 0x3f9fb0, clouds: 0, stars: 0, aurora: 0, moon: 0, deep: 1, roof: true, keep: 0.62,
    ridges: [0x3f9cb4, 0x35849f, 0x2f6d8c, 0x2c5878], ridge: [0.55, 0.5, 0, 1.15],
  },
  desk: {
    skyTop: 0x4b3548, skyMid: 0xa8694c, skyLow: 0xf2bd7c, sunGlow: [0xffb060, 0.95], sunDisc: 0xfff0c0, sunView: [0.42, 0.3, -1], sun: [0.48, 0.72, 0.46],
    sunCol: [0xffdca6, 1.85], ambSky: [0xc9a6ae, 0.86], ambGround: [0xc88a5a, 0.62], night: 0.3, fog: 0.0033,
    waterA: 0x8a5634, waterB: 0xb87a48, cloud: 0xffe0b0, cloudShade: 0xd99a70, clouds: 0, stars: 0, aurora: 0, moon: 0, roof: true, keep: 0.45,
    ridges: [0xc98a62, 0xa8664c, 0x874c42, 0x663a3a], ridge: [0, 0, 1.15, 1.7],
  },
})
