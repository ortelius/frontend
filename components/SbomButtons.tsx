'use client'

// The federated SBOM downloads for a tech stack or a collection.
import React, { useState } from 'react'
import DataObjectIcon from '@mui/icons-material/DataObject'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import { useWaitCursor } from '@/context/WaitCursorContext'
import { exportCycloneDx, exportSbomPdf, type SbomSubject } from '@/lib/sbomExport'

const BUTTON = 'flex items-center gap-2 px-4 py-2 rounded-md border text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

export default function SbomButtons ({ label, subject, disabled, onError }: {
  label: string // name of the PDF report
  subject: () => SbomSubject | Promise<SbomSubject> // what to export, gathered on click
  disabled?: boolean
  onError: (message: string | null) => void
}) {
  const [exporting, setExporting] = useState<'pdf' | 'json' | null>(null)
  useWaitCursor(!!exporting)

  const run = async (format: 'pdf' | 'json') => {
    setExporting(format)
    onError(null)
    try {
      await (format === 'pdf' ? exportSbomPdf : exportCycloneDx)(await subject())
    } catch (e) {
      onError(`SBOM export failed: ${e instanceof Error ? e.message : 'Request failed'}`)
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button" onClick={() => { void run('pdf') }} disabled={disabled || !!exporting}
        className={`${BUTTON} border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-400`}
        title="Export one SBOM report covering every component"
      >
        <PictureAsPdfIcon sx={{ width: 18, height: 18 }} />
        {exporting === 'pdf' ? 'Generating PDF…' : label}
      </button>
      <button
        type="button" onClick={() => { void run('json') }} disabled={disabled || !!exporting}
        className={`${BUTTON} border-brand-border bg-brand-card text-brand-text-soft hover:bg-brand-raised`}
        title="Export everything as one machine-readable CycloneDX file"
      >
        <DataObjectIcon sx={{ width: 18, height: 18 }} />
        {exporting === 'json' ? 'Generating JSON…' : 'CycloneDX JSON'}
      </button>
    </div>
  )
}
