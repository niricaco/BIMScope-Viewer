export interface IfcCategoryMeta {
  labelHu: string;
  discipline: 'Építészet' | 'Szerkezet' | 'Gépészet / MEP' | 'Egyéb';
  defaultHex: string;
}

const IFC_CATEGORY_MAP: Record<string, IfcCategoryMeta> = {
  IFCWALL: { labelHu: 'Falak', discipline: 'Építészet', defaultHex: '#CBD5E1' },
  IFCWALLSTANDARDCASE: { labelHu: 'Falak (Standard)', discipline: 'Építészet', defaultHex: '#CBD5E1' },
  IFCCURTAINWALL: { labelHu: 'Függönyfalak', discipline: 'Építészet', defaultHex: '#7DD3FC' },
  IFCSLAB: { labelHu: 'Födémek / Lemezek', discipline: 'Szerkezet', defaultHex: '#94A3B8' },
  IFCROOF: { labelHu: 'Tetőszerkezet', discipline: 'Építészet', defaultHex: '#64748B' },
  IFCBEAM: { labelHu: 'Gerendák', discipline: 'Szerkezet', defaultHex: '#60A5FA' },
  IFCCOLUMN: { labelHu: 'Oszlopok / Pillérek', discipline: 'Szerkezet', defaultHex: '#3B82F6' },
  IFCFOOTING: { labelHu: 'Alapozás', discipline: 'Szerkezet', defaultHex: '#475569' },
  IFCMEMBER: { labelHu: 'Rúdelemek / Merevítők', discipline: 'Szerkezet', defaultHex: '#38BDF8' },
  IFCPLATE: { labelHu: 'Acéllemezek', discipline: 'Szerkezet', defaultHex: '#60A5FA' },
  IFCDOOR: { labelHu: 'Ajtók', discipline: 'Építészet', defaultHex: '#D97706' },
  IFCWINDOW: { labelHu: 'Ablakok', discipline: 'Építészet', defaultHex: '#38BDF8' },
  IFCSTAIR: { labelHu: 'Lépcsők', discipline: 'Építészet', defaultHex: '#A1A1AA' },
  IFCSTAIRFLIGHT: { labelHu: 'Lépcsőkarok', discipline: 'Építészet', defaultHex: '#A1A1AA' },
  IFCRAILING: { labelHu: 'Korlátok', discipline: 'Építészet', defaultHex: '#E2E8F0' },
  IFCFURNISHINGELEMENT: { labelHu: 'Berendezés', discipline: 'Építészet', defaultHex: '#C084FC' },
  IFCPIPESEGMENT: { labelHu: 'Csővezetékek', discipline: 'Gépészet / MEP', defaultHex: '#F97316' },
  IFCPIPEFITTING: { labelHu: 'Csőidomok', discipline: 'Gépészet / MEP', defaultHex: '#EA580C' },
  IFCDUCTSEGMENT: { labelHu: 'Légcsatornák', discipline: 'Gépészet / MEP', defaultHex: '#10B981' },
  IFCDUCTFITTING: { labelHu: 'Légtechnikai idomok', discipline: 'Gépészet / MEP', defaultHex: '#059669' },
  IFCCABLECARRIERSEGMENT: { labelHu: 'Kábeltálcák', discipline: 'Gépészet / MEP', defaultHex: '#EAB308' },
  IFCFLOWSEGMENT: { labelHu: 'Gépészeti szakaszok', discipline: 'Gépészet / MEP', defaultHex: '#F97316' },
  IFCFLOWFITTING: { labelHu: 'Gépészeti idomok', discipline: 'Gépészet / MEP', defaultHex: '#EA580C' },
  IFCFLOWTERMINAL: { labelHu: 'Végberendezések / Anemosztát', discipline: 'Gépészet / MEP', defaultHex: '#14B8A6' },
  IFCBUILDINGELEMENTPROXY: { labelHu: 'Egyéb épületelemek', discipline: 'Egyéb', defaultHex: '#9CA3AF' },
  IFCCOVERING: { labelHu: 'Burkolatok / Álmennyezet', discipline: 'Építészet', defaultHex: '#E2E8F0' },
  IFCSPACE: { labelHu: 'Helyiségek / Terek', discipline: 'Építészet', defaultHex: '#22D3EE' },
};

export function getIfcCategoryLabel(ifcType: string): string {
  const upper = ifcType.toUpperCase();
  const meta = IFC_CATEGORY_MAP[upper];
  if (meta) {
    return `${meta.labelHu} (${formatIfcPascal(upper)})`;
  }
  return formatIfcPascal(upper);
}

export function getIfcCategoryMeta(ifcType: string): IfcCategoryMeta {
  const upper = ifcType.toUpperCase();
  return (
    IFC_CATEGORY_MAP[upper] ?? {
      labelHu: formatIfcPascal(upper),
      discipline: 'Egyéb',
      defaultHex: '#94A3B8',
    }
  );
}

function formatIfcPascal(upper: string): string {
  if (!upper.startsWith('IFC')) return upper;
  return 'Ifc' + upper.slice(3, 4) + upper.slice(4).toLowerCase();
}

export const MODEL_TINT_PALETTE = [
  '#38BDF8', // Sky
  '#F97316', // Orange
  '#10B981', // Emerald
  '#A855F7', // Purple
  '#EC4899', // Pink
  '#EAB308', // Amber
];
