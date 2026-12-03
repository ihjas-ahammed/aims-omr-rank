import type { PlusTwoDay } from './plusTwoData';

// Source: Plus Two Biology study timetable for batches B1, B2 and B3.
export const BIO_CYCLE_LABEL = '30 NOV – 06 DEC 2026';

export const BIO_TIMETABLE: PlusTwoDay[] = [
  {
    date: '2026-11-30',
    dayNo: 1,
    chapters: [
      {
        tag: 'BOTANY',
        title: 'Sexual Reproduction in Flowering Plants',
        icon: 'plus2_bio_flower',
        topics: [
          'Micro- & Megasporogenesis',
          'Pollination & Outbreeding',
          'Double Fertilisation & Endosperm',
          'Seed, Apomixis & Polyembryony'
        ]
      }
    ]
  },
  {
    date: '2026-12-01',
    dayNo: 2,
    chapters: [
      {
        tag: 'ZOOLOGY',
        title: 'Human Reproduction',
        icon: 'plus2_bio_reproduction',
        topics: [
          'Male/Female & Gametogenesis',
          'Menstrual Cycle & Fertilisation',
          'Placenta, Parturition & Lactation'
        ]
      },
      {
        tag: 'ZOOLOGY',
        title: 'Reproductive Health',
        icon: 'plus2_bio_health',
        topics: [
          'Contraceptive Methods & IUDs',
          'MTP, Amniocentesis & STIs',
          'Infertility & ART (IVF, ZIFT)'
        ]
      }
    ]
  },
  {
    date: '2026-12-02',
    dayNo: 3,
    chapters: [
      {
        tag: 'ZOOLOGY',
        title: 'Principles of Heredity and Variation',
        icon: 'plus2_bio_heredity',
        topics: [
          'Mendel’s Laws & Test Cross',
          'Co-dominance, Linkage & Recombination',
          'Sex Determination & Pedigree',
          'Mendelian & Chromosomal Disorders'
        ]
      }
    ]
  },
  {
    date: '2026-12-03',
    dayNo: 4,
    chapters: [
      {
        tag: 'ZOOLOGY',
        title: 'Molecular Basis of Inheritance',
        icon: 'plus2_bio_inheritance',
        topics: [
          'DNA Structure & Search for Proof',
          'DNA Replication & Transcription',
          'Genetic Code, tRNA & Translation',
          'Lac Operon, HGP & Fingerprinting'
        ]
      }
    ]
  },
  {
    date: '2026-12-04',
    dayNo: 5,
    chapters: [
      {
        tag: 'BOTANY',
        title: 'Biotechnology: Principles and Processes',
        icon: 'plus2_bio_biotech',
        topics: [
          'Restriction Enzymes & Gel Electrophoresis',
          'Cloning Vectors (pBR322) & Host',
          'DNA Isolation & PCR Steps',
          'Bioreactors & Downstream Processing'
        ]
      }
    ]
  },
  {
    date: '2026-12-05',
    dayNo: 6,
    chapters: [
      {
        tag: 'BOTANY',
        title: 'Biotech & Applications',
        icon: 'plus2_bio_applications',
        topics: [
          'Bt Cotton & RNAi Pest Control',
          'Human Insulin & Gene Therapy',
          'Transgenic Animals & Biopiracy'
        ]
      },
      {
        tag: 'ZOOLOGY',
        title: 'Evolution',
        icon: 'plus2_bio_evolution',
        topics: [
          'Origin of Life & Miller’s Experiment',
          'Evidence & Adaptive Radiation',
          'Hardy-Weinberg & Human Evolution'
        ]
      }
    ]
  },
  { date: '2026-12-06', exam: true, label: 'PLUS TWO BIOLOGY EXAM — ZOOLOGY 5 CH + BOTANY 3 CH' }
];
