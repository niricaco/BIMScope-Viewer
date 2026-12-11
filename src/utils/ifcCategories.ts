export interface IfcCategoryMeta {
  labelEn: string;
  labelHu: string;
  discipline: 'Architecture' | 'Structure' | 'MEP' | 'Other';
  defaultHex: string;
}

const IFC_CATEGORY_MAP: Record<string, IfcCategoryMeta> = {
  IFCWALL: { labelEn: 'Walls', labelHu: 'Falak', discipline: 'Architecture', defaultHex: '#CBD5E1' },
  IFCWALLSTANDARDCASE: { labelEn: 'Walls (Standard)', labelHu: 'Falak (Standard)', discipline: 'Architecture', defaultHex: '#CBD5E1' },
  IFCCURTAINWALL: { labelEn: 'Curtain Walls', labelHu: 'Függönyfalak', discipline: 'Architecture', defaultHex: '#7DD3FC' },
  IFCSLAB: { labelEn: 'Slabs', labelHu: 'Födémek / Lemezek', discipline: 'Structure', defaultHex: '#94A3B8' },
  IFCROOF: { labelEn: 'Roofs', labelHu: 'Tetőszerkezet', discipline: 'Architecture', defaultHex: '#64748B' },
  IFCBEAM: { labelEn: 'Beams', labelHu: 'Gerendák', discipline: 'Structure', defaultHex: '#60A5FA' },
  IFCCOLUMN: { labelEn: 'Columns', labelHu: 'Oszlopok / Pillérek', discipline: 'Structure', defaultHex: '#3B82F6' },
  IFCFOOTING: { labelEn: 'Footings', labelHu: 'Alapozás', discipline: 'Structure', defaultHex: '#475569' },
  IFCMEMBER: { labelEn: 'Members', labelHu: 'Rúdelemek / Merevítők', discipline: 'Structure', defaultHex: '#38BDF8' },
  IFCPLATE: { labelEn: 'Plates', labelHu: 'Acéllemezek', discipline: 'Structure', defaultHex: '#60A5FA' },
  IFCDOOR: { labelEn: 'Doors', labelHu: 'Ajtók', discipline: 'Architecture', defaultHex: '#D97706' },
  IFCWINDOW: { labelEn: 'Windows', labelHu: 'Ablakok', discipline: 'Architecture', defaultHex: '#38BDF8' },
  IFCSTAIR: { labelEn: 'Stairs', labelHu: 'Lépcsők', discipline: 'Architecture', defaultHex: '#A1A1AA' },
  IFCSTAIRFLIGHT: { labelEn: 'Stair Flights', labelHu: 'Lépcsőkarok', discipline: 'Architecture', defaultHex: '#A1A1AA' },
  IFCRAILING: { labelEn: 'Railings', labelHu: 'Korlátok', discipline: 'Architecture', defaultHex: '#E2E8F0' },
  IFCFURNISHINGELEMENT: { labelEn: 'Furnishing', labelHu: 'Berendezés', discipline: 'Architecture', defaultHex: '#C084FC' },
  IFCPIPESEGMENT: { labelEn: 'Pipe Segments', labelHu: 'Csővezetékek', discipline: 'MEP', defaultHex: '#F97316' },
  IFCPIPEFITTING: { labelEn: 'Pipe Fittings', labelHu: 'Csőidomok', discipline: 'MEP', defaultHex: '#EA580C' },
  IFCDUCTSEGMENT: { labelEn: 'Duct Segments', labelHu: 'Légcsatornák', discipline: 'MEP', defaultHex: '#10B981' },
  IFCDUCTFITTING: { labelEn: 'Duct Fittings', labelHu: 'Légtechnikai idomok', discipline: 'MEP', defaultHex: '#059669' },
  IFCCABLECARRIERSEGMENT: { labelEn: 'Cable Carrier Segments', labelHu: 'Kábeltálcák', discipline: 'MEP', defaultHex: '#EAB308' },
  IFCFLOWSEGMENT: { labelEn: 'Flow Segments', labelHu: 'Gépészeti szakaszok', discipline: 'MEP', defaultHex: '#F97316' },
  IFCFLOWFITTING: { labelEn: 'Flow Fittings', labelHu: 'Gépészeti idomok', discipline: 'MEP', defaultHex: '#EA580C' },
  IFCFLOWTERMINAL: { labelEn: 'Flow Terminals', labelHu: 'Végberendezések / Anemosztát', discipline: 'MEP', defaultHex: '#14B8A6' },
  IFCBUILDINGELEMENTPROXY: { labelEn: 'Building Element Proxy', labelHu: 'Egyéb épületelemek', discipline: 'Other', defaultHex: '#9CA3AF' },
  IFCCOVERING: { labelEn: 'Coverings', labelHu: 'Burkolatok / Álmennyezet', discipline: 'Architecture', defaultHex: '#E2E8F0' },
  IFCROAD: { labelEn: 'Roads', labelHu: 'Utak', discipline: 'Other', defaultHex: '#78716C' },
  IFCBRIDGE: { labelEn: 'Bridges', labelHu: 'Hidak', discipline: 'Other', defaultHex: '#A8A29E' },
  IFCRAILWAY: { labelEn: 'Railways', labelHu: 'Vasutak', discipline: 'Other', defaultHex: '#57534E' },
  IFCPAVEMENT: { labelEn: 'Pavements', labelHu: 'Útburkolatok', discipline: 'Other', defaultHex: '#6B7280' },
  IFCKERB: { labelEn: 'Kerbs', labelHu: 'Szegélyek', discipline: 'Other', defaultHex: '#9CA3AF' },
  IFCCOURSE: { labelEn: 'Courses', labelHu: 'Útrétegek', discipline: 'Other', defaultHex: '#78716C' },
  IFCRAIL: { labelEn: 'Rails', labelHu: 'Sínek', discipline: 'Other', defaultHex: '#71717A' },
  IFCTRACKELEMENT: { labelEn: 'Track Elements', labelHu: 'Pályaelemek', discipline: 'Other', defaultHex: '#71717A' },
  IFCEARTHWORKSELEMENT: { labelEn: 'Earthworks', labelHu: 'Földmunkák', discipline: 'Other', defaultHex: '#A16207' },
  IFCEARTHWORKSFILL: { labelEn: 'Earthworks Fill', labelHu: 'Feltöltés', discipline: 'Other', defaultHex: '#B45309' },
  IFCBEARING: { labelEn: 'Bearings', labelHu: 'Hídsaruk', discipline: 'Structure', defaultHex: '#3B82F6' },
  IFCDEEPFOUNDATION: { labelEn: 'Deep Foundations', labelHu: 'Mélyalapozás', discipline: 'Structure', defaultHex: '#475569' },
  IFCPILE: { labelEn: 'Piles', labelHu: 'Cölöpök', discipline: 'Structure', defaultHex: '#475569' },
  IFCGEOTECHNICALSTRATUM: { labelEn: 'Geotechnical Strata', labelHu: 'Talajrétegek', discipline: 'Other', defaultHex: '#92400E' },
  IFCSPACE: { labelEn: 'Spaces', labelHu: 'Helyiségek / Terek', discipline: 'Architecture', defaultHex: '#22D3EE' },
};

export function getIfcCategoryLabel(ifcType: string, lang: 'en' | 'hu' = 'en'): string {
  const upper = ifcType.toUpperCase();
  const meta = IFC_CATEGORY_MAP[upper];
  // Non-IFC layers (e.g. CAD drawing layers) keep their original name.
  if (ifcType.startsWith('cad:')) {
    const sep = ifcType.indexOf('|');
    return `${ifcType.slice(sep + 1)} · ${ifcType.slice(4, sep)}`;
  }
  if (!meta && !upper.startsWith('IFC')) return ifcType;
  if (meta) {
    const label = lang === 'hu' ? meta.labelHu : meta.labelEn;
    return `${label} (${formatIfcPascal(upper)})`;
  }
  return formatIfcPascal(upper);
}

export function getIfcCategoryMeta(ifcType: string): IfcCategoryMeta {
  const upper = ifcType.toUpperCase();
  return (
    IFC_CATEGORY_MAP[upper] ?? {
      labelEn: formatIfcPascal(upper),
      labelHu: formatIfcPascal(upper),
      discipline: 'Other',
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
