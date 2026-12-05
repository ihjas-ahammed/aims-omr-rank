import React, { useCallback, useEffect, useState } from 'react';
import { ThemeProvider, createTheme, CssBaseline, Box, CircularProgress, Typography } from '@mui/material';
import { ensureScorecardsRealtimeSync, scorecardsApi } from '../../services/scorecardsFirebaseService';
import ScoreViewer from './ScoreViewer.jsx';

const scorecardsTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2563c4' },
    background: { default: '#f4f6f9', paper: '#ffffff' },
  },
  typography: {
    fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
  },
});

export default function ScorecardsPage() {
  const [files, setFiles] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const refreshFiles = useCallback(async () => {
    const res = await scorecardsApi.getFiles();
    if (res && Array.isArray(res.files)) {
      setFiles(res.files);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    ensureScorecardsRealtimeSync().then(async () => {
      if (!mounted) return;
      await refreshFiles();
      if (mounted) setReady(true);
    });

    const onRtdbUpdated = () => {
      refreshFiles();
    };
    window.addEventListener('aims:rtdb-updated', onRtdbUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('aims:rtdb-updated', onRtdbUpdated);
    };
  }, [refreshFiles]);

  return (
    <ThemeProvider theme={scorecardsTheme}>
      <CssBaseline />
      <Box sx={{ minHeight: '100vh', bgcolor: '#f4f6f9', p: { xs: 1.25, sm: 2.5 }, overflowX: 'hidden' }}>
        {!ready && files.length === 0 ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 1.5 }}>
            <CircularProgress size={32} />
            <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 600 }}>
              Loading Scorecards from Firebase RTDB…
            </Typography>
          </Box>
        ) : (
          <ScoreViewer files={files} onRefreshFiles={refreshFiles} />
        )}
      </Box>
    </ThemeProvider>
  );
}
