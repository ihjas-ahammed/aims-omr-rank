import React, { useEffect, useState } from 'react';
import { ThemeProvider, createTheme, CssBaseline, Box, CircularProgress, Typography } from '@mui/material';
import { ensureAttendanceRealtimeSync } from '../../services/attendanceFirebaseService';
import Attendance from './Attendance.jsx';

const attendanceTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2563c4' },
    background: { default: '#f4f6f9', paper: '#ffffff' },
  },
  typography: {
    fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
  },
});

export default function AttendancePage() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensureAttendanceRealtimeSync().then(() => {
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <ThemeProvider theme={attendanceTheme}>
      <CssBaseline />
      <Box sx={{ minHeight: '100vh', bgcolor: '#f4f6f9', p: { xs: 1.25, sm: 2.5 }, overflowX: 'hidden' }}>
        {!ready ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 1.5 }}>
            <CircularProgress size={32} />
            <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 600 }}>
              Loading Attendance from Firebase RTDB…
            </Typography>
          </Box>
        ) : (
          <Attendance />
        )}
      </Box>
    </ThemeProvider>
  );
}
