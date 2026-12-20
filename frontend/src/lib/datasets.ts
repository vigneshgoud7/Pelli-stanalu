export interface SampleDataset {
  id: string
  label: string
  meta: string
  url: string
  filename: string
}

export const SAMPLE_DATASETS: readonly SampleDataset[] = [
  {
    id: 'sample-wedding',
    label: 'Winter shaadi (405 guests)',
    meta: '120 families · 67 elders · 17 wheelchairs',
    url: '/sample-wedding.csv',
    filename: 'sample-wedding.csv',
  },
  {
    id: 'small-10f',
    label: 'Small sangeet (33 guests)',
    meta: '10 families · quick check',
    url: '/test-data/small-10f.csv',
    filename: 'small-10f.csv',
  },
  {
    id: 'medium-50f',
    label: 'Medium reception (184 guests)',
    meta: '50 families · 41 elders',
    url: '/test-data/medium-50f.csv',
    filename: 'medium-50f.csv',
  },
  {
    id: 'edge-giant-family',
    label: 'Giant family split (221 guests)',
    meta: '60 families · 14-person family auto-split',
    url: '/test-data/edge-giant-family.csv',
    filename: 'edge-giant-family.csv',
  },
  {
    id: 'edge-tight-warm',
    label: 'Tight warmth (252 guests)',
    meta: '80 families · 86 elders compete for heaters',
    url: '/test-data/edge-tight-warm.csv',
    filename: 'edge-tight-warm.csv',
  },
] as const
