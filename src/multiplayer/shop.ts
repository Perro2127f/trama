/**
 * Catálogo de la Tienda TRAMA:
 * - Títulos con etiqueta (TAC, ARC, SLR, CRN, UNB, EMP) y efecto de luz animado
 * - Iconos / insignias exclusivas
 * - Skins de tablero y peones
 * - Efectos de entrada Versus & victoria
 */

export type ShopCategory = 'title' | 'theme' | 'icon' | 'effect';
export type ShopRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  rarity: ShopRarity;
  tag?: string;
  previewColor?: string;
  iconId?: string;
}

export const RARITY_META: Record<ShopRarity, { label: string; color: string }> = {
  common: { label: 'COMÚN', color: '#94a3b8' },
  rare: { label: 'RARO', color: '#38bdf8' },
  epic: { label: 'ÉPICO', color: '#a855f7' },
  legendary: { label: 'LEGENDARIO', color: '#f97316' },
  mythic: { label: 'MÍTICO', color: '#facc15' },
};

export const SHOP_CATALOG: ShopItem[] = [
  // Títulos y efectos de luz para el nombre
  {
    id: 'title_default',
    category: 'title',
    name: 'Sin título',
    description: 'Estilo limpio estándar.',
    price: 0,
    rarity: 'common',
    previewColor: '#94a3b8',
  },
  {
    id: 'title_cyan_pulse',
    category: 'title',
    name: 'Táctico de Arena',
    description: 'Resplandor cian y etiqueta TAC.',
    price: 260,
    rarity: 'rare',
    tag: 'TAC',
    previewColor: '#06b6d4',
  },
  {
    id: 'title_gold_light',
    category: 'title',
    name: 'Arquitecto de Muros',
    description: 'Destello dorado animado y etiqueta ARC.',
    price: 480,
    rarity: 'rare',
    tag: 'ARC',
    previewColor: '#10b981',
  },
  {
    id: 'title_neon_wave',
    category: 'title',
    name: 'Rompe Coronas',
    description: 'Degradado luminoso violeta-magenta y etiqueta CRN.',
    price: 950,
    rarity: 'epic',
    tag: 'CRN',
    previewColor: '#a855f7',
  },
  {
    id: 'title_crimson_fire',
    category: 'title',
    name: 'El Invicto',
    description: 'Brillo ígneo rojo-ámbar y etiqueta INV.',
    price: 1800,
    rarity: 'legendary',
    tag: 'INV',
    previewColor: '#ef4444',
  },

  // Skins de Peones y Tablero
  {
    id: 'theme_default',
    category: 'theme',
    name: 'Azul & Rojo',
    description: 'Contraste clásico: Azul para ti y Rojo para el rival.',
    price: 0,
    rarity: 'common',
    previewColor: '#3b82f6',
  },
  {
    id: 'theme_white_blue',
    category: 'theme',
    name: 'Blanco & Azul',
    description: 'Peón azul brillante contra blanco marfil.',
    price: 180,
    rarity: 'rare',
    previewColor: '#60a5fa',
  },
  {
    id: 'theme_crimson_emerald',
    category: 'theme',
    name: 'Terracota & Esmeralda',
    description: 'Cálido contraste naranja contra verde esmeralda.',
    price: 320,
    rarity: 'rare',
    previewColor: '#f97316',
  },
  {
    id: 'theme_violet_mint',
    category: 'theme',
    name: 'Amatista & Menta',
    description: 'Brillo violeta neón contra menta fría.',
    price: 750,
    rarity: 'epic',
    previewColor: '#a855f7',
  },
  {
    id: 'theme_gold_platinum',
    category: 'theme',
    name: 'Oro & Platino',
    description: 'Peones metálicos de edición de torneo.',
    price: 2400,
    rarity: 'mythic',
    previewColor: '#eab308',
  },
  {
    id: 'theme_sapphire_coral',
    category: 'theme',
    name: 'Zafiro & Coral',
    description: 'Azul profundo contra coral vibrante.',
    price: 420,
    rarity: 'rare',
    previewColor: '#3b82f6',
  },
  {
    id: 'theme_copper_ivory',
    category: 'theme',
    name: 'Cobre & Marfil',
    description: 'Acabado clásico de madera y bronce.',
    price: 560,
    rarity: 'epic',
    previewColor: '#d97706',
  },
  {
    id: 'theme_jade_royal',
    category: 'theme',
    name: 'Jade Real',
    description: 'Esmeralda brillante con bordes de oro suave.',
    price: 1200,
    rarity: 'legendary',
    previewColor: '#10b981',
  },

  // Iconos / Avatares comprables
  {
    id: 'icon_swords',
    category: 'icon',
    name: 'Espadas Cruzadas',
    description: 'Insignia de duelista competitivo.',
    price: 220,
    rarity: 'rare',
    previewColor: '#f97316',
    iconId: 'swords',
  },
  {
    id: 'icon_star',
    category: 'icon',
    name: 'Estrella Suprema',
    description: 'Emblema estelar de precisión.',
    price: 380,
    rarity: 'rare',
    previewColor: '#facc15',
    iconId: 'star',
  },
  {
    id: 'icon_rocket',
    category: 'icon',
    name: 'Impulso Blitz',
    description: 'Para especialistas en partidas rápidas.',
    price: 680,
    rarity: 'epic',
    previewColor: '#38bdf8',
    iconId: 'rocket',
  },
  {
    id: 'icon_trophy',
    category: 'icon',
    name: 'Trofeo Real',
    description: 'Emblema exclusivo de campeón.',
    price: 1500,
    rarity: 'legendary',
    previewColor: '#fbbf24',
    iconId: 'trophy',
  },

  // Efectos de Versus & Victoria
  {
    id: 'effect_classic',
    category: 'effect',
    name: 'Entrada Clásica',
    description: 'Versus limpio y confeti multicolor.',
    price: 0,
    rarity: 'common',
    previewColor: '#10b981',
  },
  {
    id: 'effect_gold',
    category: 'effect',
    name: 'Destello Dorado',
    description: 'Aura dorada en el Versus y lluvia de oro.',
    price: 850,
    rarity: 'epic',
    previewColor: '#fbbf24',
  },
  {
    id: 'effect_neon',
    category: 'effect',
    name: 'Onda Índigo',
    description: 'Energía eléctrica en el Versus y ráfaga neón.',
    price: 1600,
    rarity: 'legendary',
    previewColor: '#818cf8',
  },
];

export function getShopItem(id: string): ShopItem | undefined {
  return SHOP_CATALOG.find((item) => item.id === id);
}
