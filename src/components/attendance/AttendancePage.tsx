import React from 'react';
import { ThemeProvider, createTheme, CssBaseline, Box } from '@mui/material';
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

// The page opens at once; each part shows its own progress while its data loads.
export default function AttendancePage() {
  return (
    <ThemeProvider theme={attendanceTheme}>
      <CssBaseline />
      <Box sx={{ minHeight: '100vh', bgcolor: '#f4f6f9', p: { xs: 1.25, sm: 2.5 }, overflowX: 'hidden' }}>
        <Attendance />
      </Box>
    </ThemeProvider>
  );
}
