import type { CsvRowError, Family } from '../types'

// Limits from docs/build-plan.md "Settled details"
export const MAX_FAMILIES = 200
export const MAX_GUESTS = 1000

export interface ParsedCsv {
  families: Family[]
  errors: CsvRowError[]
  fileError: string | null
}

interface CsvRecord {
  cells: string[]
  line: number
}

// Minimal RFC-4180-ish parser: quoted fields, "" escapes, CRLF, blank lines skipped.
function parseCsv(text: string): CsvRecord[] {
  const records: CsvRecord[] = []
  let cells: string[] = []
  let field = ''
  let inQuotes = false
  let line = 1
  let recordLine = 1

  const endField = () => {
    cells.push(field)
    field = ''
  }
  const endRecord = () => {
    endField()
    if (cells.some((c) => c.trim() !== '')) records.push({ cells, line: recordLine })
    cells = []
  }

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        if (c === '\n') line++
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      endField()
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      line++
      endRecord()
      recordLine = line
    } else {
      field += c
    }
  }
  endRecord()
  return records
}

const splitNames = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s !== '')

const toInt = (raw: string | undefined): number | null => {
  const t = (raw ?? '').trim()
  if (t === '') return 0
  if (!/^-?\d+$/.test(t)) return null
  return parseInt(t, 10)
}

export function parseFamiliesCsv(text: string): ParsedCsv {
  const records = parseCsv(text.replace(/^﻿/, ''))
  const errors: CsvRowError[] = []
  if (records.length === 0) {
    return { families: [], errors, fileError: 'The file is empty.' }
  }

  const header = records[0].cells.map((h) => h.trim().toLowerCase())
  const col = (name: string) => header.indexOf(name)
  const idx = {
    family: col('family'),
    size: col('size'),
    elders: col('elders'),
    wheelchairs: col('wheelchairs'),
    sit_with: col('sit_with'),
    keep_apart: col('keep_apart'),
  }
  const required = ['family', 'size'] as const
  for (const key of required) {
    if (idx[key] === -1) {
      return {
        families: [],
        errors,
        fileError: `Missing required column "${key}". Expected header: family,size,elders,wheelchairs,sit_with,keep_apart`,
      }
    }
  }

  const families: Family[] = []
  const seen = new Set<string>()
  let totalGuests = 0

  // First pass: build the name set so sit_with/keep_apart can be validated.
  const names = new Set<string>()
  for (const rec of records.slice(1)) {
    const name = (rec.cells[idx.family] ?? '').trim()
    if (name !== '') names.add(name)
  }

  for (const rec of records.slice(1)) {
    const { line } = rec
    const cell = (i: number) => (i === -1 ? undefined : rec.cells[i])
    const name = (cell(idx.family) ?? '').trim()
    if (name === '') {
      errors.push({ row: line, message: 'Missing family name' })
      continue
    }
    if (seen.has(name)) {
      errors.push({ row: line, message: `Duplicate family name "${name}"` })
      continue
    }
    seen.add(name)

    const size = toInt(cell(idx.size))
    const elders = toInt(cell(idx.elders))
    const wheelchairs = toInt(cell(idx.wheelchairs))
    if (size === null || size < 1) {
      errors.push({ row: line, message: `"${name}": size must be a whole number of at least 1` })
      continue
    }
    if (elders === null || elders < 0 || wheelchairs === null || wheelchairs < 0) {
      errors.push({ row: line, message: `"${name}": elders and wheelchairs must be whole numbers` })
      continue
    }
    if (elders > size || wheelchairs > size) {
      errors.push({ row: line, message: `"${name}": elders or wheelchair users exceed family size ${size}` })
      continue
    }

    const sitWith = splitNames(cell(idx.sit_with))
    const keepApart = splitNames(cell(idx.keep_apart))
    const unknown = [...sitWith, ...keepApart].filter((n) => !names.has(n))
    if (unknown.length > 0) {
      errors.push({ row: line, message: `"${name}": unknown name(s) in sit_with/keep_apart: ${[...new Set(unknown)].join(', ')}` })
      continue
    }

    families.push({ name, size, elders, wheelchairs, sit_with: sitWith, keep_apart: keepApart })
    totalGuests += size
  }

  if (families.length === 0 && errors.length === 0) {
    return { families, errors, fileError: 'No family rows found.' }
  }
  if (families.length > MAX_FAMILIES) {
    return { families: [], errors, fileError: `Too many families: ${families.length} (max ${MAX_FAMILIES}).` }
  }
  if (totalGuests > MAX_GUESTS) {
    return { families: [], errors, fileError: `Too many guests: ${totalGuests} (max ${MAX_GUESTS}).` }
  }

  return { families, errors, fileError: null }
}

export function summarize(families: Family[]) {
  return {
    guests: families.reduce((n, f) => n + f.size, 0),
    families: families.length,
    elders: families.reduce((n, f) => n + f.elders, 0),
    wheelchairs: families.reduce((n, f) => n + f.wheelchairs, 0),
  }
}
