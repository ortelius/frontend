/**
 * POST /pdf/generate-sbom-pdf
 *
 * Accepts endpoint + release vulnerability data and returns a landscape PDF
 * in the "Federated Component Evidence Details" style (matching sbom.pdf).
 *
 * Pure Node.js — no Python, no native deps.
 * Add to package.json:  "pdfkit": "^0.15.x"
 */
import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
// @ts-ignore – pdfkit ships its own types via @types/pdfkit
import PDFDocument from 'pdfkit'

// ── Types ─────────────────────────────────────────────────────────────────────

interface VulnRow {
  cve_id: string
  severity_rating: string
  severity_score: number
  package: string
  affected_version: string
  fixed_in?: string[]
}

interface SbomPackage {
  name: string
  version: string
  purl: string
  licenses: string[]
}

interface ReleaseForPDF {
  packages?: SbomPackage[]
  release_name: string
  release_version: string
  vulnerabilities: VulnRow[]
}

interface SbomPDFData {
  kind?: 'Tech Stack' | 'Collection'
  name: string
  not_included?: string[] // components with no scan data
  releases: ReleaseForPDF[]
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PAGE_W = 792  // landscape letter
const PAGE_H = 612
const MARGIN = 18

// Column definitions for Severity Tables (must sum to ≤ PAGE_W − 2*MARGIN = 756)
const COLS = [
  { label: 'Release',     w: 110 },
  { label: 'Version',     w:  95 },
  { label: 'Package',     w: 160 },
  { label: 'Pkg Version', w:  80 },
  { label: 'CVE',         w: 115 },
  { label: 'Severity',    w:  50 },
  { label: 'Score',       w:  34 },
  { label: 'Fixed In',    w: 112 },
]

// Ortelius brand: green and gray from the logo, purple from the application.
// The green is too light for text on white, so it is only used for shapes.
const BRAND = {
  green:  '#3DFF47',
  purple: '#2D1D60',
  solid:  '#4C1D95',
  gray:   '#636363',
  slate:  '#CBD5E1',
  banner: '#E0E7FF',
  text:   '#0F172A',
}

// ── Contextual Severity Palette Themes ────────────────────────────────────────
const SEV_THEMES: Record<string, { header: string; stroke: string; bg1: string; bg2: string; text: string }> = {
  CRITICAL: { header: '#DC2626', stroke: '#991B1B', bg1: '#FEF2F2', bg2: '#FEE2E2', text: '#DC2626' }, // Crimson Red
  HIGH:     { header: '#F97316', stroke: '#C2410C', bg1: '#FFF7ED', bg2: '#FFEDD5', text: '#F97316' }, // Safety Orange
  MEDIUM:   { header: '#EAB308', stroke: '#B45309', bg1: '#FEFCE8', bg2: '#FEF9C3', text: '#CA8A04' }, // Vibrant Amber Gold
  LOW:      { header: '#5B21B6', stroke: '#4C1D95', bg1: '#F5F3FF', bg2: '#E0E7FF', text: '#5B21B6' }, // Ortelius Purple
  CLEAN:    { header: '#10B981', stroke: '#047857', bg1: '#ECFDF5', bg2: '#D1FAE5', text: '#10B981' }, // Compliant Emerald Green
}

const HDR_H = 20
const ROW_H = 20

// ── Helpers ───────────────────────────────────────────────────────────────────

function trunc(s: string | undefined | null, n = 28): string {
  const str = String(s ?? '')
  return str.length > n ? str.slice(0, n - 1) + '\u2026' : str
}

// The full package name: "golang.org/x/net", not just "net".
function pkgName(pkg: string): string {
  if (!pkg) return '—'
  if (!pkg.startsWith('pkg:')) return pkg
  const path = pkg.slice(pkg.indexOf('/') + 1).split(/[?#]/)[0].replace(/@[^@/]*$/, '')
  return path.replace(/%40/g, '@').replace(/%2F/gi, '/')
}

// A row is as tall as its tallest cell needs, so that nothing is cut off.
// The font must be set before calling.
function rowHeight(doc: InstanceType<typeof PDFDocument>, cells: string[], widths: number[]): number {
  return Math.max(ROW_H, ...cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - 6 }) + 12))
}

function sevTheme(rating: string) {
  return SEV_THEMES[(rating ?? '').toUpperCase()] ?? { header: '#666666', stroke: '#444444', bg1: '#FFFFFF', bg2: '#F9F9F9', text: '#666666' }
}

// ── Drawing primitives ────────────────────────────────────────────────────────

function drawTableHeader(doc: InstanceType<typeof PDFDocument>, y: number, severityKey: string): number {
  const theme = sevTheme(severityKey)
  let x = MARGIN
  for (const col of COLS) {
    doc.rect(x, y, col.w, HDR_H).fillAndStroke(theme.header, theme.stroke)
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#FFFFFF')
       .text(col.label, x + 3, y + 6, { width: col.w - 6, height: HDR_H - 6, ellipsis: true })
    x += col.w
  }
  return y + HDR_H
}

interface FullRow extends VulnRow {
  release_name: string
  release_version: string
}

// Draws one data row, starting a new page with a fresh header if it won't fit.
function drawDataRow(doc: InstanceType<typeof PDFDocument>, row: FullRow, y: number, isAlt: boolean, severityKey: string): number {
  const theme = sevTheme(severityKey)
  const bg = isAlt ? theme.bg2 : theme.bg1

  const cells: string[] = [
    row.release_name,
    row.release_version,
    pkgName(row.package),
    row.affected_version || '—',
    row.cve_id,
    (row.severity_rating ?? '').toUpperCase(),
    row.severity_score ? row.severity_score.toFixed(1) : '—',
    (row.fixed_in ?? []).join(', ') || '—',
  ]

  doc.font('Helvetica').fontSize(7)
  const h = rowHeight(doc, cells, COLS.map(c => c.w))
  if (y + h > PAGE_H - MARGIN) {
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: MARGIN })
    y = drawTableHeader(doc, MARGIN, severityKey)
  }

  let x = MARGIN
  for (let i = 0; i < COLS.length; i++) {
    doc.rect(x, y, COLS[i].w, h).fillAndStroke(bg, '#E5E7EB')
    const textOpts: any = { width: COLS[i].w - 6 }

    if (i === 4 && row.cve_id && row.cve_id !== '—') {
      textOpts.link = `https://osv.dev/vulnerability/${row.cve_id}`
      doc.font('Helvetica').fontSize(7).fillColor(BRAND.solid)
    } else if (i === 5) {
      doc.font('Helvetica-Bold').fontSize(7).fillColor(theme.text)
    } else {
      doc.font('Helvetica').fontSize(7).fillColor('#1F2937')
    }
    doc.text(cells[i], x + 3, y + 6, textOpts)
    x += COLS[i].w
  }
  return y + h
}

function maybeNewPage(doc: InstanceType<typeof PDFDocument>, y: number, needed: number): number {
  if (y + needed > PAGE_H - MARGIN) {
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: MARGIN })
    return MARGIN
  }
  return y
}

// A plain table whose header repeats on each page.
function drawTable(doc: InstanceType<typeof PDFDocument>, y: number, title: string, cols: { label: string; w: number }[], rows: string[][]): number {
  const widths = cols.map(c => c.w)
  const header = (top: number) => {
    let x = MARGIN
    for (const col of cols) {
      doc.rect(x, top, col.w, HDR_H).fillAndStroke(BRAND.purple, BRAND.purple)
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(col.label, x + 3, top + 6, { width: col.w - 6 })
      x += col.w
    }
    return top + HDR_H
  }

  y = maybeNewPage(doc, y, 16 + HDR_H + ROW_H * 2)
  doc.font('Helvetica-Bold').fontSize(12).fillColor(BRAND.purple).text(title, MARGIN, y)
  y = header(y + 16)

  rows.forEach((cells, n) => {
    doc.font('Helvetica').fontSize(7)
    const h = rowHeight(doc, cells, widths)
    if (y + h > PAGE_H - MARGIN) {
      doc.addPage({ size: [PAGE_W, PAGE_H], margin: MARGIN })
      y = header(MARGIN)
    }
    let x = MARGIN
    cells.forEach((cell, i) => {
      doc.rect(x, y, widths[i], h).fillAndStroke(n % 2 === 0 ? '#F9FAFB' : '#F3F4F6', '#E5E7EB')
      doc.font('Helvetica').fontSize(7).fillColor('#1F2937').text(cell, x + 3, y + 6, { width: widths[i] - 6 })
      x += widths[i]
    })
    y += h
  })
  return y + 14
}

// Each package once, however many components use it.
function inventory(releases: ReleaseForPDF[]) {
  const found = new Map<string, SbomPackage & { usedBy: Set<string> }>()
  for (const r of releases) {
    for (const p of r.packages ?? []) {
      const key = p.purl || `${p.name}@${p.version}`
      let entry = found.get(key)
      if (!entry) found.set(key, entry = { ...p, licenses: [], usedBy: new Set() })
      entry.licenses = [...new Set([...entry.licenses, ...p.licenses])]
      entry.usedBy.add(r.release_name)
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
}

// ── Custom Title Page ─────────────────────────────────────────────────────────

const reportTitle = (data: SbomPDFData) =>
  data.kind === 'Collection' ? 'Federated Collection SBOM' : 'Tech Stack Federated SBOM'

function drawTitlePage(doc: InstanceType<typeof PDFDocument>, data: SbomPDFData) {
  // --- Left Geometric Shapes ---
  
  // 1. Light Gray Polygon (Top Left)
  doc.polygon([0, 0], [310, 0], [200, 290], [0, 290])
  doc.fill(BRAND.slate)

  // 2. Dark Gray Diagonal Stripe (Middle Left)
  doc.polygon([310, 0], [420, 0], [300, 290], [200, 290])
  doc.fill(BRAND.purple)

  // 3. Orange Polygon (Bottom Left)
  doc.polygon([0, 290], [200, 290], [360, 600], [0, 600])
  doc.fill(BRAND.green)

  // 4. Dark Gray Diagonal Stripe (Bottom Left)
  doc.polygon([200, 290], [240, 290], [390, 600], [360, 600])
  doc.fill(BRAND.purple)

  // --- Bottom Edge Ribbon ---
  doc.rect(0, 600, PAGE_W, 12).fill(BRAND.purple)

  // --- Bottom Right Geometric Ribbon ---

  // 1. Dark Gray Ribbon
  doc.polygon([550, 540], [PAGE_W, 540], [PAGE_W, 570], [565, 570])
  doc.fill(BRAND.purple)

  // 2. Tiny Orange Accent Tab
  doc.polygon([545, 540], [550, 540], [565, 570], [560, 570])
  doc.fill(BRAND.green)

  // --- Logo Image ---
  try {
    const logoPath = path.join(process.cwd(), 'public', 'pdf-logo.png')
    if (fs.existsSync(logoPath)) {
      // On white at the top right, where the colour logo is meant to sit.
      doc.image(logoPath, 514, 36, { width: 250 })
    }
  } catch (e) {
    console.warn('Could not load pdf-logo.png for PDF title page:', e)
  }

  // --- Typography ---

  // Large Right-Aligned Title
  const titleX = 350
  let titleY = 180

  doc.font('Helvetica-Bold').fontSize(54)
  const words = data.kind === 'Collection' ? ['FEDERATED', 'COLLECTION'] : ['TECH STACK', 'FEDERATED']
  doc.fillColor(BRAND.text).text(words[0], titleX, titleY, { width: 400, align: 'right' })
  titleY += 58
  doc.text(words[1], titleX, titleY, { width: 400, align: 'right' })
  titleY += 58
  doc.fillColor(BRAND.solid).text('SBOM', titleX, titleY, { width: 400, align: 'right' })

  // Which tech stack, under the title
  titleY += 76
  doc.fontSize(20).fillColor(BRAND.text)
     .text(`${data.kind ?? 'Tech Stack'} SBOM for: ${trunc(data.name, 60)}`, titleX, titleY, { width: 400, align: 'right' })
  doc.font('Helvetica').fontSize(13).fillColor(BRAND.gray)
     .text(`Components: ${data.releases.length}`, titleX, doc.y + 6, { width: 400, align: 'right' })

  // A stack icon in the green area: a top layer with two more showing below it.
  const cx = 125, cy = 415, half = 70, rise = 35, gap = 30
  doc.polygon([cx, cy - rise], [cx + half, cy], [cx, cy + rise], [cx - half, cy]).fill(BRAND.purple)
  doc.save().lineWidth(11).lineCap('round').lineJoin('round')
  for (const y of [cy + gap, cy + gap * 2]) {
    doc.moveTo(cx - half, y).lineTo(cx, y + rise).lineTo(cx + half, y).stroke(BRAND.purple)
  }
  doc.restore()

  // Generated Date (Bottom Right on Ribbon)
  const now = new Date()
  const formattedDate = now.toLocaleDateString('en-US', {
    month: 'long', day: '2-digit', year: 'numeric'
  }) + ' at ' + now.toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
  })

  doc.font('Helvetica').fontSize(9).fillColor('#FFFFFF')
  doc.text(formattedDate, 570, 550, { width: 210, align: 'center' })
}

// ── PDF builder ───────────────────────────────────────────────────────────────

function buildPDF(data: SbomPDFData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_W, PAGE_H],
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      autoFirstPage: true,
      info: {
        Title: `SBOM — ${data.name}`,
        Author: 'Ortelius',
        Subject: reportTitle(data),
      },
    })

    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    // 1. Draw the Custom Title Page
    drawTitlePage(doc, data)

    // 2. Add a fresh page for the main report content
    doc.addPage({ size: [PAGE_W, PAGE_H], margin: MARGIN })
    let y = MARGIN

    // ── Document Sub-Title / Header ─────────────────────────────────────────
    try {
      const logoPath = path.join(process.cwd(), 'public', 'pdf-logo.png')
      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, MARGIN, y, { width: 150 })
        doc.rect(MARGIN, y + 56, PAGE_W - MARGIN * 2, 3).fill(BRAND.green)
        y += 70
      }
    } catch (e) {
      console.warn('Could not load pdf-logo.png for PDF header:', e)
    }

    doc.font('Helvetica-Bold').fontSize(16).fillColor(BRAND.purple)
       .text(reportTitle(data), MARGIN, y)
    y += 22

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111111')
       .text(`${data.kind ?? 'Tech Stack'}: ${data.name}`, MARGIN, y)
    y += 18

    if (data.not_included?.length) {
      const note = `Not included: ${data.not_included.join(', ')}`
      doc.font('Helvetica').fontSize(8).fillColor(BRAND.gray)
         .text(note, MARGIN, y, { width: PAGE_W - MARGIN * 2 })
      y = doc.y + 8
    }

    // ── Summary bar ────────────────────────────────────────────────────────
    // "Clean" rows (packages with no known vulnerability) are carried in the
    // same `vulnerabilities` array so they can render in the "No Risk
    // Packages" section — exclude them from the CVE tally.
    const isActualCVE = (v: VulnRow) => (v.severity_rating ?? '').toUpperCase() !== 'CLEAN'
    const total = data.releases.reduce((s, r) => s + r.vulnerabilities.filter(isActualCVE).length, 0)
    const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, CLEAN: 0 }
    for (const r of data.releases) {
      for (const v of r.vulnerabilities) {
        const k = (v.severity_rating ?? '').toUpperCase()
        if (k in counts) counts[k]++
      }
    }

    const sumCols = [
      { label: 'Total CVEs', val: String(total),            color: BRAND.text },
      { label: 'Critical',   val: String(counts.CRITICAL),  color: '#DC2626' },
      { label: 'High',       val: String(counts.HIGH),      color: '#F97316' },
      { label: 'Medium',     val: String(counts.MEDIUM),    color: '#CA8A04' },
      { label: 'Low',        val: String(counts.LOW),       color: SEV_THEMES.LOW.text },
    ]
    const SUM_W = 100, SUM_H = 24
    let sx = MARGIN
    for (const s of sumCols) {
      doc.rect(sx, y, SUM_W, SUM_H).fillAndStroke(BRAND.banner, BRAND.slate)
      doc.font('Helvetica-Bold').fontSize(7).fillColor('#555555')
         .text(s.label, sx + 4, y + 4, { width: SUM_W - 8, lineBreak: false })
      doc.font('Helvetica-Bold').fontSize(11).fillColor(s.color)
         .text(s.val, sx + 4, y + 13, { width: SUM_W - 8, lineBreak: false })
      sx += SUM_W
    }
    y += SUM_H + 20

    // ── Release Versions Table (NEW) ───────────────────────────────────────
    // Prevent orphaned 'Release Versions' heading
    const relSpaceNeeded = 35 + HDR_H + (data.releases.length > 0 ? ROW_H : 0)
    y = maybeNewPage(doc, y, relSpaceNeeded)
    
    doc.font('Helvetica-Bold').fontSize(12).fillColor(BRAND.purple)
       .text('Release Versions', MARGIN, y)
    y += 16

    const relCols = [
      { label: 'Release Name',   w: 300 },
      { label: 'Version',        w: 256 },
      { label: 'CVE Count',      w: 200 },
    ]

    // Draw Release Table Header
    y = maybeNewPage(doc, y, HDR_H)
    let rx = MARGIN
    for (const col of relCols) {
      doc.rect(rx, y, col.w, HDR_H).fillAndStroke(BRAND.purple, BRAND.purple) 
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF')
         .text(col.label, rx + 4, y + 6, { width: col.w - 8, height: HDR_H - 6, ellipsis: true })
      rx += col.w
    }
    y += HDR_H

    // Stream Release Rows
    for (let i = 0; i < data.releases.length; i++) {
      const rel = data.releases[i]
      y = maybeNewPage(doc, y, ROW_H)
      
      if (y === MARGIN) {
        let rxx = MARGIN
        for (const col of relCols) {
          doc.rect(rxx, y, col.w, HDR_H).fillAndStroke(BRAND.purple, BRAND.purple)
          doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF')
             .text(col.label, rxx + 4, y + 6, { width: col.w - 8, height: HDR_H - 6, ellipsis: true })
          rxx += col.w
        }
        y += HDR_H
      }

      const bg = i % 2 === 0 ? '#F9FAFB' : '#F3F4F6'
      let rxx = MARGIN

      doc.rect(rxx, y, relCols[0].w, ROW_H).fillAndStroke(bg, '#E5E7EB')
      doc.font('Helvetica').fontSize(8).fillColor('#1F2937')
         .text(trunc(rel.release_name, 45), rxx + 4, y + 6, { width: relCols[0].w - 8, height: ROW_H - 6, ellipsis: true })
      rxx += relCols[0].w

      doc.rect(rxx, y, relCols[1].w, ROW_H).fillAndStroke(bg, '#E5E7EB')
      doc.font('Helvetica').fontSize(8).fillColor('#1F2937')
         .text(trunc(rel.release_version, 35), rxx + 4, y + 6, { width: relCols[1].w - 8, height: ROW_H - 6, ellipsis: true })
      rxx += relCols[1].w

      doc.rect(rxx, y, relCols[2].w, ROW_H).fillAndStroke(bg, '#E5E7EB')
      doc.font('Helvetica').fontSize(8).fillColor('#1F2937')
         .text(String(rel.vulnerabilities?.filter(isActualCVE).length || 0), rxx + 4, y + 6, { width: relCols[2].w - 8, height: ROW_H - 6, ellipsis: true })

      y += ROW_H
    }
    y += 20

    // ── Per-Severity Sections ──────────────────────────────────────────────
    const SECTIONS = [
      { key: 'CRITICAL', label: 'Critical Risk Packages' },
      { key: 'HIGH',     label: 'High Risk Packages' },
      { key: 'MEDIUM',   label: 'Medium Risk Packages' },
      { key: 'LOW',      label: 'Low Risk Packages' },
      { key: 'CLEAN',    label: 'No Risk Packages' },
    ]

    for (const sec of SECTIONS) {
      const matchingRows: FullRow[] = []
      for (const release of data.releases) {
        for (const v of release.vulnerabilities) {
          if ((v.severity_rating ?? '').toUpperCase() === sec.key) {
            matchingRows.push({
              ...v,
              release_name: release.release_name,
              release_version: release.release_version,
            })
          }
        }
      }

      const spaceNeeded = matchingRows.length === 0 
          ? 35 + 18 
          : 35 + HDR_H + ROW_H

      y = maybeNewPage(doc, y, spaceNeeded)
      doc.font('Helvetica-Bold').fontSize(12).fillColor(BRAND.purple)
         .text(sec.label, MARGIN, y)
      y += 16

      if (matchingRows.length === 0) {
        doc.font('Helvetica').fontSize(8).fillColor('#10B981')
           .text(`No ${sec.key.toLowerCase()} risk packages found in this ${(data.kind ?? 'Tech Stack').toLowerCase()}.`, MARGIN + 4, y)
        y += 18
        continue
      }

      matchingRows.sort((a, b) => {
        const scoreA = Number(a.severity_score) || 0
        const scoreB = Number(b.severity_score) || 0
        if (scoreB !== scoreA) return scoreB - scoreA

        const pkgA = String(a.package ?? '')
        const pkgB = String(b.package ?? '')
        const pkgComp = pkgA.localeCompare(pkgB)
        if (pkgComp !== 0) return pkgComp

        return String(a.release_name ?? '').localeCompare(String(b.release_name ?? ''))
      })

      y = maybeNewPage(doc, y, HDR_H)
      y = drawTableHeader(doc, y, sec.key)

      for (let i = 0; i < matchingRows.length; i++) {
        y = drawDataRow(doc, matchingRows[i], y, i % 2 === 0, sec.key)
      }
      y += 14
    }

    // ── Licenses and package inventory ─────────────────────────────────────
    const packages = inventory(data.releases)
    if (packages.length > 0) {
      const NONE = 'Not recorded in the SBOM'
      const counts = new Map<string, number>()
      for (const p of packages) {
        for (const license of p.licenses.length ? p.licenses : [NONE]) counts.set(license, (counts.get(license) ?? 0) + 1)
      }
      y = drawTable(doc, y, 'License Summary', [{ label: 'License', w: 556 }, { label: 'Packages', w: 200 }],
        [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([license, n]) => [license, String(n)]))

      y = drawTable(doc, y, `Package Inventory (${packages.length})`,
        [{ label: 'Package', w: 150 }, { label: 'Version', w: 80 }, { label: 'License', w: 110 }, { label: 'Identifier (purl)', w: 266 }, { label: 'Used By', w: 150 }],
        packages.map(p => [p.name, p.version, p.licenses.join(', ') || '—', p.purl || '—', [...p.usedBy].join(', ')]))
    }

    // ── Footer ─────────────────────────────────────────────────────────────
    y = maybeNewPage(doc, y, 20)
    const ts = new Date().toISOString().slice(0, 16).replace('T', ' ')
    doc.font('Helvetica').fontSize(7).fillColor(BRAND.gray)
       .text(`Generated by Ortelius · ${ts} UTC`, MARGIN, y + 8, {
         width: PAGE_W - MARGIN * 2,
         align: 'center',
       })

    doc.end()
  })
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const data: SbomPDFData = await req.json()
    const pdf = await buildPDF(data)
    const filename = `${(data.name ?? 'sbom').replace(/[^a-z0-9_-]/gi, '_')}-sbom-${new Date().toISOString().split('T')[0]}.pdf`

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return new NextResponse(msg, { status: 500 })
  }
}