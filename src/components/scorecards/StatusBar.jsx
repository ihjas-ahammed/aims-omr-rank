import React from 'react';
import * as MaterialUI from '@mui/material';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

window.StatusBar = function StatusBar({ status, accentColor = '#2563c4' }) {
    const { Box, Typography, LinearProgress } = MaterialUI;
    if (!status.loading && !status.done) return null;
    const color = status.isError ? '#c62828' : accentColor;
    const bg = status.isError ? 'rgba(198,40,40,0.04)' : `${accentColor}0a`;
    const border = status.isError ? 'rgba(198,40,40,0.2)' : `${accentColor}26`;
    return (
        <Box sx={{
            mt: 2.5, borderRadius: '10px',
            border: `1px solid ${border}`,
            background: bg,
            overflow: 'hidden',
        }}>
            {status.loading && (
                <LinearProgress
                    variant={status.progress > 0 ? "determinate" : "indeterminate"}
                    value={status.progress}
                    sx={{
                        height: 3,
                        bgcolor: 'rgba(0,0,0,0.04)',
                        '& .MuiLinearProgress-bar': { background: `linear-gradient(90deg, ${color}aa, ${color})`, borderRadius: 0 }
                    }}
                />
            )}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5 }}>
                {status.loading && (
                    <Box sx={{
                        width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0,
                        animation: 'pulse 1.4s ease-in-out infinite',
                        boxShadow: `0 0 8px ${color}88`,
                        '@keyframes pulse': { '0%, 100%': { opacity: 1, transform: 'scale(1)' }, '50%': { opacity: 0.4, transform: 'scale(0.85)' } }
                    }} />
                )}
                {status.isError && <span style={{ fontSize: 14 }}>⚠</span>}
                {status.done && !status.isError && <span style={{ fontSize: 14, color: '#1d8f6e' }}>✓</span>}
                <Typography sx={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 12,
                    color: status.isError ? '#c62828' : '#1a1714',
                    fontWeight: 600,
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                }}>{status.text}</Typography>
                {status.progress > 0 && (
                    <Typography sx={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12, color, fontWeight: 700,
                        flexShrink: 0,
                    }}>{Math.round(status.progress)}%</Typography>
                )}
            </Box>
        </Box>
    );
};

export default window.StatusBar;
