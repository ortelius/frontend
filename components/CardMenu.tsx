'use client'

// Three-dot menu for a card that is itself clickable.
import React, { useState } from 'react'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import MoreVertIcon from '@mui/icons-material/MoreVert'

export default function CardMenu ({ label, items }: { label: string, items: Array<{ label: string, onSelect: () => void }> }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  return (
    // Events from the menu bubble through React to the card, so stop them here.
    <div onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <IconButton size="small" aria-label={label} aria-haspopup="menu" aria-expanded={!!anchor} onClick={e => setAnchor(e.currentTarget)} sx={{ color: 'var(--color-brand-muted)' }}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { backgroundColor: 'var(--color-brand-card)', color: 'var(--color-brand-text)', border: '1px solid var(--color-brand-border)' } } }}
      >
        {items.map(item => (
          <MenuItem key={item.label} dense onClick={() => { setAnchor(null); item.onSelect() }}>{item.label}</MenuItem>
        ))}
      </Menu>
    </div>
  )
}
