import type { CategoryId, MerchantRule } from './types'

export const CATEGORIES: Record<CategoryId, string> = {
  vivienda: 'Vivienda', suministros: 'Luz, agua y gas', telefonia: 'Teléfono e internet',
  suscripciones: 'Suscripciones', seguros: 'Seguros', supermercado: 'Supermercado',
  restaurantes: 'Bares y restaurantes', transporte: 'Transporte', compras: 'Compras',
  salud: 'Salud', ocio: 'Ocio', educacion: 'Educación', impuestos: 'Impuestos',
  prestamos: 'Préstamos', comisiones: 'Comisiones', efectivo: 'Efectivo', bizum: 'Bizum',
  nomina: 'Nómina', otros_ingresos: 'Otros ingresos', traspasos: 'Traspasos propios', otros: 'Sin categoría',
}

export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

// Se prueba en orden: lo más específico va primero.
const RULES: [CategoryId, RegExp][] = [
  ['traspasos', /\bTRASPASO\b/],
  ['nomina', /\bNOMINA\b/],
  ['bizum', /\bBIZUM\b/],
  ['efectivo', /\b(CAJERO|REINTEGRO|DISPOSICION EFECTIVO)\b/],
  ['suscripciones', /NETFLIX|SPOTIFY|\bHBO\b|HBOMAX|\bMAX\.COM|DISNEY ?(PLUS|\+)|AMAZON PRIME|PRIME VIDEO|AMZN PRIME|APPLE\.COM|ITUNES|ICLOUD|GOOGLE ?\*? ?(ONE|STORAGE|PLAY|GOOGLE)|YOUTUBE|DAZN|FILMIN|AUDIBLE|KINDLE UNL|MICROSOFT|ADOBE|DROPBOX|OPENAI|CHATGPT|ANTHROPIC|CLAUDE\.AI|PLAYSTATION|NINTENDO|XBOX|PATREON|NOTION|CANVA|GITHUB/],
  ['telefonia', /MOVISTAR|TELEFONICA|VODAFONE|\bORANGE\b|MASMOVIL|YOIGO|\bDIGI\b|LOWI|PEPEPHONE|JAZZTEL|SIMYO|FINETWORK|\bO2\b|EUSKALTEL/],
  ['suministros', /IBERDROLA|ENDESA|NATURGY|REPSOL (LUZ|ELECT|COMERCIALIZADORA)|TOTALENERGIES|HOLALUZ|OCTOPUS|CURENERGIA|ENERGIA XXI|\bEDP\b|AIGUES|\bAGUAS?\b|CANAL DE ISABEL|AGBAR|EMASESA|AQUALIA|ENERGIA|\bGAS\b/],
  ['seguros', /MAPFRE|\bAXA\b|ALLIANZ|MUTUA|LINEA DIRECTA|GENERALI|SEGURCAIXA|ADESLAS|SANITAS|\bDKV\b|ASISA|OCASO|SANTALUCIA|VIDACAIXA|ZURICH|\bSEGUROS?\b/],
  ['vivienda', /ALQUILER|HIPOTECA|COMUNIDAD (DE )?PROP|\bCDAD\b|COM(\.|UNIDAD)? PROP/],
  ['prestamos', /PRESTAMO|COFIDIS|CETELEM|FINANCIERA|CAIXABANK PAYMENTS/],
  ['impuestos', /AGENCIA TRIBUTARIA|\bAEAT\b|HACIENDA|AYUNTAMIENTO|\bAJUNTAMENT\b|\bIBI\b|\bTGSS\b|SEGURIDAD SOCIAL|\bDGT\b|IMPUESTO/],
  ['comisiones', /COMISION|MANTENIMIENTO CUENTA|CUOTA TARJETA/],
  ['supermercado', /MERCADONA|CARREFOUR|\bLIDL\b|\bALDI\b|\bDIA\b|CONSUM|ALCAMPO|EROSKI|BONPREU|ESCLAT|CONDIS|CAPRABO|HIPERCOR|AHORRAMAS|FROIZ|GADIS|SUPERSOL|SUPERMERC|\bBM\b|COVIRAN|MASYMAS|EL JAMON/],
  ['educacion', /COLEGIO|ESCUELA|ESCOLA|UNIVERSI|ACADEMIA|GUARDERIA|INSTITUTO/],
  ['ocio', /GIMNASIO|\bGYM\b|BASIC.?FIT|MCFIT|VIVAGYM|DIR CLUB|CINE|YELMO|TICKET|ENTRADAS|STEAM|UBISOFT|EPIC GAMES|DECATHLON|BOOKING|AIRBNB|HOTEL/],
  ['transporte', /REPSOL|CEPSA|MOEVE|\bBP\b|GALP|SHELL|PETROPRIX|BALLENOIL|PLENOIL|GASOLINERA|\bITV\b|RENFE|\bTMB\b|\bMETRO\b|TUSSAM|\bEMT\b|\bUBER\b(?! ?\*? ?EATS)|CABIFY|FREENOW|\bTAXI\b|PARKING|APARCAMIENTO|AUTOPISTA|PEAJE|VUELING|RYANAIR|IBERIA\b|ALSA\b|BLABLACAR/],
  ['restaurantes', /GLOVO|UBER ?\*? ?EATS|JUST ?EAT|TELEPIZZA|DOMINO|MCDONALD|BURGER|\bKFC\b|STARBUCKS|RESTAURANT|CAFETERIA|\bCAFE\b|\bBAR\b|PIZZ|SUSHI|TABERNA|ABACERIA|BODEGUITA|CERVECER|PANADERIA|FORN\b/],
  ['salud', /FARMACIA|CLINICA|DENTAL|DENTISTA|OPTICA|HOSPITAL|FISIO|MEDIC/],
  ['compras', /AMAZON|AMZN|ZARA|INDITEX|\bH&M\b|PRIMARK|IKEA|EL CORTE INGLES|MEDIA ?MARKT|FNAC|LEROY|ALIEXPRESS|SHEIN|TEMU|WALLAPOP|VINTED|PCCOMPONENTES|PAYPAL|MANGO/],
]

export function categorize(name: string, extra: string, amount: number, merchant = '', learned?: Map<string, CategoryId>): CategoryId {
  const own = learned?.get(merchant)
  if (own) return own
  // Un cargo que menciona la nómina es dinero que apartas a otra cuenta, no un sueldo.
  if (amount < 0 && /\bNOMINA\b/.test(normalize(name))) return 'traspasos'
  // El nombre manda; "más datos" solo desempata.
  for (const text of [normalize(name), normalize(extra)])
    for (const [cat, re] of RULES) if (re.test(text)) return cat
  if (amount > 0 && /\b(DEVOLUCION|REEMBOLSO|ABONO COMPRA)\b/.test(normalize(name))) return 'compras'
  return amount > 0 ? 'otros_ingresos' : 'otros'
}

export const rulesMap = (rules: MerchantRule[]) => new Map(rules.map(r => [r.merchant, r.category]))

const FILLER = /\b(RECIBO|RECIBOS|ADEUDO|ADEUDOS|DOMICILIACION|DOMICILIADO|COMPRA|COMPRAS|PAGO|PAGOS|CARGO|TARJETA|TARJ|TRANSFERENCIA|TRANSF|TRF|SEPA|INMEDIATA|CON|EN|DE|DEL|LA|EL|A|POR|SU|FAVOR|REF|REFERENCIA|CORE|NUM|NRO|S\.?L\.?U?|S\.?A\.?U?|ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC|ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\b\.?/g

function strip(s: string) {
  return normalize(s)
    .replace(/\S*\d{3,}\S*/g, ' ') // referencias, contratos, tarjetas
    .replace(/\b\d+([/.-]\d+)*\b/g, ' ')
    .replace(FILLER, ' ')
    .replace(/[^A-Z0-9&+. ]/g, ' ')
    .replace(/(^|\s)\.+|\.+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim()
}
/** Clave estable del comercio, sin fechas, referencias ni palabras del banco. */
export function merchantKey(name: string, extra: string) {
  const fromName = strip(name)
  if (fromName.length >= 2 && fromName !== 'BIZUM') return fromName
  const fromExtra = strip(extra)
  return [fromName, fromExtra].filter(Boolean).join(' ') || normalize(name) || 'SIN NOMBRE'
}

export function prettyName(s: string) {
  const t = s.replace(/\s+/g, ' ').trim().replace(/^(RECIBO|ADEUDO)( DE)? (?=\S)/i, '')
  if (t !== t.toUpperCase()) return t
  return t.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
}
