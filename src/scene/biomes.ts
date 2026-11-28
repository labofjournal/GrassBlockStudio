export type BiomeId = 'classic' | 'jungle' | 'savanna' | 'snowy';

export type AtmosphereMode = 'studio' | 'sky';

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  swatch: string;
  accentColor: string;
  grassPalette: string[];
  grassDarkEdge: string;
  soilPalette: string[];
  soilShadowPalette: string[];
  stonePalette: string[];
  tuftColors: string[];
  flowerPetals: string[];
  flowerCenter: string;
  stemColor: string;
  particleColor: string;
  isSnowy?: boolean;
}

export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  classic: {
    id: 'classic',
    name: 'Classic Plains',
    swatch: '#689c39',
    accentColor: '#78b045',
    grassPalette: ['#5b8731', '#689c39', '#4e7529', '#78b045'],
    grassDarkEdge: '#3e6120',
    soilPalette: ['#866043', '#755339', '#966d4d', '#63452f'],
    soilShadowPalette: ['#523926', '#46301f'],
    stonePalette: ['#7d7d7d', '#6b6b6b', '#8e8e8e'],
    tuftColors: ['#689c39', '#78b045', '#5b8731', '#85bf4e'],
    flowerPetals: ['#e84a3c', '#f5d142', '#f4f7fa'],
    flowerCenter: '#f2b705',
    stemColor: '#467326',
    particleColor: '#b7f589',
  },
  jungle: {
    id: 'jungle',
    name: 'Lush Jungle',
    swatch: '#399e2d',
    accentColor: '#4ec93c',
    grassPalette: ['#2f7d24', '#399e2d', '#24611b', '#4cb83b'],
    grassDarkEdge: '#1c4f15',
    soilPalette: ['#704c34', '#5e3e29', '#825a3f', '#4f3321'],
    soilShadowPalette: ['#3d2718', '#332013'],
    stonePalette: ['#6c756d', '#5c665d', '#7f8780'],
    tuftColors: ['#399e2d', '#4cb83b', '#2f7d24', '#5fd64b'],
    flowerPetals: ['#ff5ca8', '#9d4edd', '#ff9e00'],
    flowerCenter: '#ffe066',
    stemColor: '#26661c',
    particleColor: '#7dff8b',
  },
  savanna: {
    id: 'savanna',
    name: 'Savanna Dry',
    swatch: '#a6923c',
    accentColor: '#c4ad49',
    grassPalette: ['#968234', '#a6923c', '#7d6b28', '#baa447'],
    grassDarkEdge: '#66561e',
    soilPalette: ['#946642', '#825635', '#a6744e', '#6e472a'],
    soilShadowPalette: ['#5c3b22', '#4d301a'],
    stonePalette: ['#8a8178', '#756d64', '#9e958b'],
    tuftColors: ['#baa447', '#a6923c', '#8f7c30', '#ccb656'],
    flowerPetals: ['#f28705', '#f2cb05', '#e05a2b'],
    flowerCenter: '#593315',
    stemColor: '#736426',
    particleColor: '#ffda75',
  },
  snowy: {
    id: 'snowy',
    name: 'Snowy Grass',
    swatch: '#d8edf5',
    accentColor: '#9ad3eb',
    grassPalette: ['#d8edf5', '#edf7fa', '#c2dde8', '#e3f2f7'],
    grassDarkEdge: '#688c66',
    soilPalette: ['#7a5c47', '#694e3b', '#8a6953', '#574030'],
    soilShadowPalette: ['#473325', '#3b291d'],
    stonePalette: ['#868e96', '#727a82', '#9aa3ab'],
    tuftColors: ['#b5d4de', '#8ab09a', '#cde5ed', '#7aa18a'],
    flowerPetals: ['#f0f8ff', '#a2d2ff', '#cdb4db'],
    flowerCenter: '#ffd166',
    stemColor: '#5c8069',
    particleColor: '#d9f4ff',
    isSnowy: true,
  },
};

export const BIOME_LIST: BiomeDefinition[] = [
  BIOMES.classic,
  BIOMES.jungle,
  BIOMES.savanna,
  BIOMES.snowy,
];
