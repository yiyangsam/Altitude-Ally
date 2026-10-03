import Papa from 'papaparse';
import type { Product, ProductOption } from './DataContext';

const EXPECTED_HEADERS = [
  'Name',
  'Category',
  'Price',
  'Sale Unit',
  'Short Description',
  'Long Description',
  'Variation Names',
  'Variation Extra Prices',
  'Portion Names',
  'Portion Extra Prices',
  'Picture URLs'
] as const;

const DEFAULT_PRODUCT_IMAGE = 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=1000';

export type ImportedProduct = Omit<Product, 'id'>;

export interface ProductImportRow {
  sourceRow: number;
  name: string;
  product?: ImportedProduct;
  errors: string[];
  warnings: string[];
  imageCount: number;
}

export interface ProductImportResult {
  rows: ProductImportRow[];
  parserWarnings: string[];
}

function normalizeHeader(value: string) {
  return value.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function splitList(value: string) {
  return value
    .split(/[,\uFF0C;\uFF1B|\r\n]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function splitImages(value: string) {
  return value
    .split(/[\uFF0C;\uFF1B|\r\n]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function parseMoney(value: string) {
  const normalized = value.replace(/[\s\u0E3F$]/g, '').replace(/,/g, '');
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function optionId(sourceRow: number, group: 'variation' | 'portion', index: number, name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || index.toString();
  return `import-${sourceRow}-${group}-${index}-${slug}`;
}

function parseOptions(
  sourceRow: number,
  group: 'variation' | 'portion',
  namesValue: string,
  pricesValue: string,
  errors: string[],
  warnings: string[]
) {
  const names = splitList(namesValue);
  const priceValues = splitList(pricesValue);

  if (names.length === 0 && priceValues.length > 0) {
    errors.push(`${group === 'variation' ? 'Variation' : 'Portion'} prices were supplied without names.`);
    return [];
  }
  if (names.length === 0) return [];

  if (priceValues.length === 0) {
    warnings.push(`${group === 'variation' ? 'Variation' : 'Portion'} prices were blank, so all were set to 0.`);
  } else if (priceValues.length !== names.length) {
    errors.push(`${group === 'variation' ? 'Variation' : 'Portion'} names and prices must have the same number of comma-separated values.`);
    return [];
  }

  return names.map((name, index) => {
    const price = priceValues.length === 0 ? 0 : parseMoney(priceValues[index]);
    if (!Number.isFinite(price)) {
      errors.push(`${group === 'variation' ? 'Variation' : 'Portion'} price "${priceValues[index]}" is not a valid number.`);
    }
    return {
      id: optionId(sourceRow, group, index, name),
      name,
      price,
      availability: 'visible' as const,
      pricingMode: 'additive' as const
    };
  });
}

function normalizeOptionPrices(options: ProductOption[]) {
  if (options.length === 0) return { minimum: 0, options };
  const minimum = Math.min(...options.map(option => option.price));
  return {
    minimum,
    options: options.map(option => ({ ...option, price: roundMoney(option.price - minimum) }))
  };
}

export function parseProductImportCsv(csvText: string): ProductImportResult {
  const parsed = Papa.parse<string[]>(csvText, {
    skipEmptyLines: false
  });

  const rows = parsed.data.map(row => row.map(cell => String(cell ?? '').trim()));
  const normalizedHeaders = EXPECTED_HEADERS.map(normalizeHeader);
  const headerIndex = rows.findIndex(row => normalizedHeaders.every((header, index) => normalizeHeader(row[index] || '') === header));

  if (headerIndex < 0) {
    throw new Error(`The CSV header was not found. Keep these columns in order: ${EXPECTED_HEADERS.join(', ')}.`);
  }

  const parserWarnings = parsed.errors.map(error => {
    const rowLabel = typeof error.row === 'number' ? `Row ${error.row + 1}: ` : '';
    return `${rowLabel}${error.message}`;
  });

  const importRows: ProductImportRow[] = [];

  rows.slice(headerIndex + 1).forEach((row, relativeIndex) => {
    if (row.every(cell => !cell)) return;

    const sourceRow = headerIndex + relativeIndex + 2;
    const [
      name,
      category,
      priceValue,
      unit,
      description,
      details,
      variationNames,
      variationPrices,
      portionNames,
      portionPrices,
      imageValues
    ] = row;
    const errors: string[] = [];
    const warnings: string[] = [];
    const listedPrice = parseMoney(priceValue || '');

    if (!name) errors.push('Product name is required.');
    if (!category) errors.push('Category is required.');
    if (!unit) errors.push('Sale unit is required.');
    if (!Number.isFinite(listedPrice) || listedPrice < 0) errors.push('Price must be a valid number of 0 or more.');

    // Variation is intentionally processed first; the storefront also presents it first.
    const rawVariations = parseOptions(sourceRow, 'variation', variationNames || '', variationPrices || '', errors, warnings);
    const rawPortions = parseOptions(sourceRow, 'portion', portionNames || '', portionPrices || '', errors, warnings);
    const images = splitImages(imageValues || '');

    if (!description) warnings.push('Short description is blank.');
    if (images.length === 0) warnings.push('No picture URL was supplied, so the default product image will be used.');
    if (images.length > 1) warnings.push(`Only the first of ${images.length} picture URLs will be used.`);

    const normalizedVariations = normalizeOptionPrices(rawVariations);
    const normalizedPortions = normalizeOptionPrices(rawPortions);
    const basePrice = roundMoney(listedPrice + normalizedVariations.minimum + normalizedPortions.minimum);
    if (Number.isFinite(basePrice) && basePrice < 0) errors.push('The lowest possible price cannot be below 0.');

    const product = errors.length === 0 ? {
      name,
      category,
      price: basePrice,
      unit,
      description: description || '',
      details: details || '',
      variations: normalizedVariations.options,
      portions: normalizedPortions.options,
      image: images[0] || DEFAULT_PRODUCT_IMAGE,
      availability: 'visible' as const
    } : undefined;

    importRows.push({ sourceRow, name: name || '(unnamed row)', product, errors, warnings, imageCount: images.length });
  });

  if (importRows.length === 0) {
    throw new Error('The CSV contains the header but no product rows.');
  }

  return { rows: importRows, parserWarnings };
}
