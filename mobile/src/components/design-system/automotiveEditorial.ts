import {Platform} from 'react-native';

export const automotiveEditorial={
  ivory:'#FAF7F2',
  champagne:'#E8DCCB',
  bronze:'#C5A080',
  copper:'#A47752',
  espresso:'#38271F',
  night:'#241913',
  serif:Platform.select({ios:'Georgia',android:'serif',web:'Georgia'}),
  glassRadius:26,
} as const;

